"use server";

// Single-user app with no auth yet. Don't expose it to the internet until auth is added (planned in M5).

import { and, between, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  copies,
  copyTags,
  features,
  films,
  labels,
  lines,
  releaseFilms,
  releases,
  tags,
  watches,
  wishlist,
} from "@/db/schema";
import { isSameFilm } from "@/lib/films";
import { getMovieDetails, isTmdbConfigured, type FilmDetails } from "@/lib/tmdb";
import { normalizeUpc } from "@/lib/upc";
import { combineWishes } from "@/lib/wishlist";
import {
  copyFieldsSchema,
  featureFormSchema,
  labelFormSchema,
  lineFormSchema,
  newWatchSchema,
  parseForm,
  releaseFormSchema,
  watchFieldsSchema,
  wishFieldsSchema,
  wishFilmsSchema,
  type CopyFields,
  type FilmInput,
  formValues,
  type FormState,
  type WatchFields,
  type WishFields,
} from "@/lib/validation";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Enrich TMDB-backed films with directors/runtime. Falls back to what the form sent if TMDB is unavailable. */
async function resolveFilmDetails(input: FilmInput[]): Promise<FilmDetails[]> {
  return Promise.all(
    input.map(async (f) => {
      const fallback: FilmDetails = {
        tmdbId: f.tmdbId,
        title: f.title,
        originalTitle: f.originalTitle ?? null,
        year: f.year,
        posterUrl: f.posterUrl ?? null,
        directors: [],
        runtime: null,
      };
      if (!f.tmdbId || !isTmdbConfigured()) return fallback;
      const existing = await db
        .select({ id: films.id })
        .from(films)
        .where(eq(films.tmdbId, f.tmdbId))
        .limit(1);
      if (existing.length) return fallback; // already stored; no need to refetch
      try {
        return await getMovieDetails(f.tmdbId);
      } catch (err) {
        console.error(`TMDB details for ${f.tmdbId} failed`, err);
        return fallback;
      }
    }),
  );
}

/**
 * Find or create each film; returns film ids in the same order. A film typed by hand and its TMDB entry are kept as
 * one record: the manual one becomes the TMDB one, or is merged into it if both already exist.
 */
async function upsertFilms(tx: Tx, details: FilmDetails[]): Promise<number[]> {
  const ids: number[] = [];
  for (const d of details) ids.push(await upsertFilm(tx, d));
  return [...new Set(ids)];
}

async function upsertFilm(tx: Tx, d: FilmDetails): Promise<number> {
  const year = d.year;
  const twins =
    year === null
      ? []
      : (await tx.select().from(films).where(between(films.year, year - 1, year + 1)))
          .filter((f) => isSameFilm(f, d))
          .sort((a, b) => Math.abs(a.year! - year) - Math.abs(b.year! - year));
  const manualTwins = twins.filter((f) => f.tmdbId === null);

  if (d.tmdbId === null) {
    const tmdbTwin = twins.find((f) => f.tmdbId !== null);
    if (tmdbTwin) return tmdbTwin.id;
    const [found] = await tx
      .select({ id: films.id })
      .from(films)
      .where(and(isNull(films.tmdbId), eq(films.title, d.title), year === null ? isNull(films.year) : eq(films.year, year)))
      .limit(1);
    if (found) return found.id;
  } else {
    const [found] = await tx.select({ id: films.id }).from(films).where(eq(films.tmdbId, d.tmdbId)).limit(1);
    const id = found?.id ?? manualTwins[0]?.id;
    if (id !== undefined) {
      if (!found) await tx.update(films).set(d).where(eq(films.id, id));
      for (const twin of manualTwins) if (twin.id !== id) await mergeFilm(tx, twin.id, id);
      return id;
    }
  }

  const [created] = await tx.insert(films).values(d).returning({ id: films.id });
  return created.id;
}

/**
 * Fold a manually added film into its TMDB entry: watches, wishes and every release holding it move over, then the
 * manual entry goes.
 */
async function mergeFilm(tx: Tx, fromId: number, intoId: number) {
  // A release that already holds both just drops the manual one.
  const holdsBoth = tx
    .select({ id: releaseFilms.releaseId })
    .from(releaseFilms)
    .where(eq(releaseFilms.filmId, intoId));
  await tx.delete(releaseFilms).where(and(eq(releaseFilms.filmId, fromId), inArray(releaseFilms.releaseId, holdsBoth)));
  await tx.update(releaseFilms).set({ filmId: intoId }).where(eq(releaseFilms.filmId, fromId));
  await tx.update(watches).set({ filmId: intoId }).where(eq(watches.filmId, fromId));
  const [kept] = await tx.select().from(wishlist).where(eq(wishlist.filmId, intoId)).limit(1);
  if (kept) {
    // Both were wished for: one entry is enough.
    const others = await tx.select().from(wishlist).where(eq(wishlist.filmId, fromId));
    await tx.update(wishlist).set(others.reduce(combineWishes, combineWishes(kept, kept))).where(eq(wishlist.id, kept.id));
    await tx.delete(wishlist).where(eq(wishlist.filmId, fromId));
  } else {
    await tx.update(wishlist).set({ filmId: intoId }).where(eq(wishlist.filmId, fromId));
  }
  await tx.delete(films).where(eq(films.id, fromId));
}

/** Copy columns from validated form fields. Blank fields become null so an edit can clear them. */
function copyValues(c: CopyFields) {
  return {
    acquiredOn: c.acquiredOn ?? null,
    pricePaid: c.pricePaid ?? null,
    store: c.store ?? null,
    condition: c.condition ?? null,
    hasSlipcover: c.hasSlipcover,
    isSealed: c.isSealed,
    location: c.location ?? null,
    notes: c.notes ?? null,
  };
}

/** Replace a copy's tags with `names`, creating any tags that don't exist yet. */
async function setCopyTags(tx: Tx, copyId: number, names: string[]) {
  await tx.delete(copyTags).where(eq(copyTags.copyId, copyId));
  if (!names.length) return;
  await tx
    .insert(tags)
    .values(names.map((name) => ({ name })))
    .onConflictDoNothing();
  const tagRows = await tx.select({ id: tags.id }).from(tags).where(inArray(tags.name, names));
  await tx.insert(copyTags).values(tagRows.map((t) => ({ copyId, tagId: t.id })));
}

async function insertCopy(tx: Tx, releaseId: number, c: CopyFields) {
  const [copy] = await tx
    .insert(copies)
    .values({ releaseId, ...copyValues(c) })
    .returning({ id: copies.id });
  await setCopyTags(tx, copy.id, c.tags);
}

export async function saveRelease(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(releaseFormSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };
  const d = parsed.data;

  const idRaw = Number(formData.get("id"));
  const editingId = Number.isInteger(idRaw) && idRaw > 0 ? idRaw : null;

  // Set when this release is an edition for an existing "any edition" wish.
  const wishIdRaw = Number(formData.get("wishId"));
  const wishId = Number.isInteger(wishIdRaw) && wishIdRaw > 0 ? wishIdRaw : null;

  const [line] = await db.select({ id: lines.id }).from(lines).where(eq(lines.id, d.lineId)).limit(1);
  if (!line) return { errors: { lineId: "That line no longer exists" }, values: formValues(formData) };

  const details = await resolveFilmDetails(d.films);

  const values = {
    lineId: d.lineId,
    spineNumber: d.spineNumber ?? null,
    title: d.title,
    releaseDate: d.releaseDate ?? null,
    format: d.format,
    region: d.region ?? null,
    editionType: d.editionType,
    limitedQty: d.limitedQty ?? null,
    upc: d.upc ?? null,
    transferNotes: d.transferNotes ?? null,
    isOop: d.isOop,
  };

  let releaseId: number;
  try {
    releaseId = await db.transaction(async (tx) => {
      let id: number;
      if (editingId) {
        const updated = await tx
          .update(releases)
          .set(values)
          .where(eq(releases.id, editingId))
          .returning({ id: releases.id });
        if (!updated.length) throw new Error("Release not found");
        id = editingId;
        await tx.delete(releaseFilms).where(eq(releaseFilms.releaseId, id));
      } else {
        const [created] = await tx.insert(releases).values(values).returning({ id: releases.id });
        id = created.id;
      }

      const findWish = async () =>
        wishId ? (await tx.select().from(wishlist).where(eq(wishlist.id, wishId)).limit(1))[0] : undefined;
      const wishBefore = await findWish();
      const filmIds = await upsertFilms(tx, details);
      await tx.insert(releaseFilms).values(
        filmIds.map((filmId, i) => ({ releaseId: id, filmId, position: i })),
      );

      if (!editingId) {
        // Only if the release still holds the wished-for film; the form lets you swap films.
        // If saving the films merged the wish into another for the same film, that one stands in for it.
        const merged = wishBefore && !(await findWish());
        const filmWish = wishBefore
          ? and(merged ? undefined : eq(wishlist.id, wishBefore.id), inArray(wishlist.filmId, filmIds))
          : null;
        if (d.own) {
          await insertCopy(tx, id, d);
          if (filmWish) await tx.delete(wishlist).where(filmWish);
        } else if (d.wish) {
          const wish = { releaseId: id, filmId: null, ...wishValues(d) };
          const narrowed = filmWish
            ? await tx.update(wishlist).set(wish).where(filmWish).returning({ id: wishlist.id })
            : [];
          if (!narrowed.length) await tx.insert(wishlist).values(wish);
        }
      }
      return id;
    });
  } catch (err) {
    console.error(err);
    return {
      errors: {},
      message: "Couldn't save the release. Check the server log for details.",
      values: formValues(formData),
    };
  }

  revalidatePath("/");
  redirect(`/releases/${releaseId}`);
}

export async function deleteRelease(releaseId: number) {
  await db.delete(releases).where(eq(releases.id, releaseId));
  revalidatePath("/");
  redirect("/");
}

export async function addCopy(releaseId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(copyFieldsSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };
  await db.transaction((tx) => insertCopy(tx, releaseId, parsed.data));
  revalidatePath(`/releases/${releaseId}`);
  return { errors: {}, message: "Copy added." };
}

export async function updateCopy(
  copyId: number,
  releaseId: number,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseForm(copyFieldsSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };
  try {
    await db.transaction(async (tx) => {
      const updated = await tx
        .update(copies)
        .set(copyValues(parsed.data))
        .where(and(eq(copies.id, copyId), eq(copies.releaseId, releaseId)))
        .returning({ id: copies.id });
      if (!updated.length) throw new Error("Copy not found");
      await setCopyTags(tx, copyId, parsed.data.tags);
    });
  } catch (err) {
    console.error(err);
    return {
      errors: {},
      message: "Couldn't save the copy. Check the server log for details.",
      values: formValues(formData),
    };
  }
  revalidatePath(`/releases/${releaseId}`);
  revalidatePath("/");
  return { errors: {}, message: "Copy saved." };
}

export async function deleteCopy(copyId: number, releaseId: number) {
  await db.delete(copies).where(eq(copies.id, copyId));
  revalidatePath(`/releases/${releaseId}`);
}

export async function addFeature(releaseId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(featureFormSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };
  await db.insert(features).values({ releaseId, ...parsed.data });
  revalidatePath(`/releases/${releaseId}`);
  return { errors: {}, message: "Feature added." };
}

export async function deleteFeature(featureId: number, releaseId: number) {
  await db.delete(features).where(eq(features.id, featureId));
  revalidatePath(`/releases/${releaseId}`);
}

export async function createLabel(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(labelFormSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };
  const inserted = await db.insert(labels).values(parsed.data).onConflictDoNothing().returning();
  if (!inserted.length) {
    return { errors: { name: "A label with that name already exists" }, values: formValues(formData) };
  }
  revalidatePath("/labels");
  return { errors: {}, message: `Added ${parsed.data.name}.` };
}

export async function createLine(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(lineFormSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };
  const dup = await db
    .select({ id: lines.id })
    .from(lines)
    .where(and(eq(lines.labelId, parsed.data.labelId), eq(lines.name, parsed.data.name)))
    .limit(1);
  if (dup.length) {
    return { errors: { name: "That label already has a line with this name" }, values: formValues(formData) };
  }
  await db.insert(lines).values(parsed.data);
  revalidatePath("/labels");
  return { errors: {}, message: `Added ${parsed.data.name}.` };
}

/** Confirm a scan: store the code on a release so the next scan of it resolves locally. */
export async function assignUpc(releaseId: number, rawUpc: string) {
  const upc = normalizeUpc(rawUpc);
  if (!upc) throw new Error("Not a valid UPC/EAN");
  const updated = await db
    .update(releases)
    .set({ upc })
    .where(eq(releases.id, releaseId))
    .returning({ id: releases.id });
  if (!updated.length) throw new Error("Release not found");
  revalidatePath("/");
  redirect(`/releases/${releaseId}`);
}

export async function setLineSpines(lineId: number, hasSpineNumbers: boolean) {
  await db.update(lines).set({ hasSpineNumbers }).where(eq(lines.id, lineId));
  revalidatePath("/labels");
}

/** Wishlist and watch changes show up on many pages (release, collection, spines), so refresh them all. */
function refreshEverything() {
  revalidatePath("/", "layout");
}

const failed = (message: string, formData: FormData): FormState => ({
  errors: {},
  message,
  values: formValues(formData),
});

/** Runs a form's database work; an unexpected error becomes a message, so what was typed isn't lost. */
async function saving(formData: FormData, run: () => Promise<FormState>): Promise<FormState> {
  try {
    return await run();
  } catch (err) {
    return saveFailed(err, formData);
  }
}

function saveFailed(err: unknown, formData: FormData): FormState {
  console.error(err);
  return failed("Couldn't save. Check the server log for details.", formData);
}

function wishValues(w: WishFields) {
  return { targetPrice: w.targetPrice ?? null, priority: w.priority, notes: w.notes ?? null };
}

export async function wishForRelease(releaseId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(wishFieldsSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };
  return saving(formData, async (): Promise<FormState> => {
    const problem = await db.transaction(async (tx) => {
      const [release] = await tx.select({ id: releases.id }).from(releases).where(eq(releases.id, releaseId)).limit(1);
      if (!release) return "That release no longer exists.";
      const [dup] = await tx.select({ id: wishlist.id }).from(wishlist).where(eq(wishlist.releaseId, releaseId)).limit(1);
      if (dup) return "Already on your wishlist.";
      await tx.insert(wishlist).values({ releaseId, ...wishValues(parsed.data) });
      return null;
    });
    if (problem) return failed(problem, formData);
    refreshEverything();
    return { errors: {}, message: "Added to your wishlist." };
  });
}

/** Wishlist films when any edition will do. Films already wished for are left as they are. */
export async function wishForFilms(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(wishFilmsSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };
  return saving(formData, async (): Promise<FormState> => {
    const details = await resolveFilmDetails(parsed.data.films);
    const { added, skipped } = await db.transaction(async (tx) => {
      const filmIds = await upsertFilms(tx, details);
      const existing = await tx
        .select({ filmId: wishlist.filmId })
        .from(wishlist)
        .where(inArray(wishlist.filmId, filmIds));
      const have = new Set(existing.map((e) => e.filmId));
      const fresh = filmIds.filter((id) => !have.has(id));
      if (fresh.length) {
        await tx.insert(wishlist).values(fresh.map((filmId) => ({ filmId, ...wishValues(parsed.data) })));
      }
      return { added: fresh.length, skipped: filmIds.length - fresh.length };
    });
    refreshEverything(); // even with nothing added, since saving the films may have merged two
    if (!added) return failed("Already on your wishlist.", formData);
    const already = skipped ? ` ${skipped} already on the list.` : "";
    return { errors: {}, message: `Added ${added} film${added === 1 ? "" : "s"}.${already}` };
  });
}

export async function updateWish(wishId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(wishFieldsSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };
  return saving(formData, async (): Promise<FormState> => {
    const updated = await db
      .update(wishlist)
      .set(wishValues(parsed.data))
      .where(eq(wishlist.id, wishId))
      .returning({ id: wishlist.id });
    if (!updated.length) return failed("That wishlist entry no longer exists.", formData);
    refreshEverything();
    return { errors: {}, message: "Saved." };
  });
}

export async function deleteWish(wishId: number) {
  await db.delete(wishlist).where(eq(wishlist.id, wishId));
  refreshEverything();
}

/** The release picked in an edition select, if it holds the film. */
async function chosenEdition(tx: Tx, filmId: number | null, formData: FormData): Promise<number | null> {
  const chosen = Number(formData.get("releaseId"));
  if (!Number.isInteger(chosen) || !filmId) return null;
  const [match] = await tx
    .select({ id: releaseFilms.releaseId })
    .from(releaseFilms)
    .where(and(eq(releaseFilms.releaseId, chosen), eq(releaseFilms.filmId, filmId)))
    .limit(1);
  return match?.id ?? null;
}

/** Narrow an any-edition wish to one catalogued edition, keeping its priority, target price and notes. */
export async function chooseEdition(wishId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  return saving(formData, async (): Promise<FormState> => {
    const problem = await db.transaction(async (tx): Promise<FormState | null> => {
      const [wish] = await tx.select().from(wishlist).where(eq(wishlist.id, wishId)).limit(1);
      if (!wish?.filmId) return failed("That any-edition wish no longer exists.", formData);
      const releaseId = await chosenEdition(tx, wish.filmId, formData);
      if (!releaseId) return { errors: { releaseId: "Choose an edition" }, values: formValues(formData) };
      const [dup] = await tx.select({ id: wishlist.id }).from(wishlist).where(eq(wishlist.releaseId, releaseId)).limit(1);
      if (dup) return { errors: { releaseId: "That edition is already on your wishlist" }, values: formValues(formData) };
      await tx.update(wishlist).set({ releaseId, filmId: null }).where(eq(wishlist.id, wishId));
      return null;
    });
    if (problem) return problem;
    refreshEverything();
    return { errors: {}, message: "Saved." };
  });
}

/** "Mark acquired": turn a wish into a Copy. A film wish also says which edition was bought (`releaseId`). */
export async function acquireWish(wishId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(copyFieldsSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };

  const result = await db.transaction(async (tx): Promise<{ releaseId: number } | { state: FormState }> => {
    const [wish] = await tx.select().from(wishlist).where(eq(wishlist.id, wishId)).limit(1);
    if (!wish) return { state: failed("That wishlist entry no longer exists.", formData) };
    let releaseId = wish.releaseId;
    if (!releaseId) {
      releaseId = await chosenEdition(tx, wish.filmId, formData);
      if (!releaseId) {
        return { state: { errors: { releaseId: "Choose the edition you got" }, values: formValues(formData) } };
      }
    }
    await insertCopy(tx, releaseId, parsed.data);
    await tx.delete(wishlist).where(eq(wishlist.id, wishId));
    return { releaseId };
  }).catch((err: unknown) => ({ state: saveFailed(err, formData) }));

  if ("state" in result) return result.state;
  refreshEverything();
  redirect(`/releases/${result.releaseId}`);
}

function watchValues(w: WatchFields) {
  return { watchedOn: w.watchedOn, rating: w.rating ?? null, copyId: w.copyId ?? null, notes: w.notes ?? null };
}

/** Whether a copy's release holds the film, i.e. the film could have been watched from it. */
async function copyHoldsFilm(copyId: number, filmId: number) {
  const [row] = await db
    .select({ id: copies.id })
    .from(copies)
    .innerJoin(releaseFilms, eq(releaseFilms.releaseId, copies.releaseId))
    .where(and(eq(copies.id, copyId), eq(releaseFilms.filmId, filmId)))
    .limit(1);
  return Boolean(row);
}

export async function logWatch(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(newWatchSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };
  return saving(formData, async (): Promise<FormState> => {
    const { filmId, copyId } = parsed.data;
    const [film] = await db.select({ id: films.id }).from(films).where(eq(films.id, filmId)).limit(1);
    if (!film) return { errors: { filmId: "That film no longer exists" }, values: formValues(formData) };
    if (copyId && !(await copyHoldsFilm(copyId, filmId))) {
      return { errors: { copyId: "That copy doesn't have this film" }, values: formValues(formData) };
    }
    await db.insert(watches).values({ filmId, ...watchValues(parsed.data) });
    refreshEverything();
    return { errors: {}, message: "Watch logged." };
  });
}

export async function updateWatch(watchId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(watchFieldsSchema, formData);
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };
  return saving(formData, async (): Promise<FormState> => {
    const [watch] = await db.select({ filmId: watches.filmId, copyId: watches.copyId }).from(watches).where(eq(watches.id, watchId)).limit(1);
    if (!watch) return failed("That watch no longer exists.", formData);
    const { copyId } = parsed.data;
    // The copy already recorded stays valid even if its release's films have changed since.
    if (copyId && copyId !== watch.copyId && !(await copyHoldsFilm(copyId, watch.filmId))) {
      return { errors: { copyId: "That copy doesn't have this film" }, values: formValues(formData) };
    }
    await db.update(watches).set(watchValues(parsed.data)).where(eq(watches.id, watchId));
    refreshEverything();
    return { errors: {}, message: "Saved." };
  });
}

export async function deleteWatch(watchId: number) {
  await db.delete(watches).where(eq(watches.id, watchId));
  refreshEverything();
}
