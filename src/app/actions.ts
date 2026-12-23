"use server";

// Single-user app with no auth yet. Don't expose it to the internet until auth is added (planned in M5).

import { and, eq, inArray, isNull } from "drizzle-orm";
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
} from "@/db/schema";
import { getMovieDetails, isTmdbConfigured, type FilmDetails } from "@/lib/tmdb";
import { normalizeUpc } from "@/lib/upc";
import {
  copyFieldsSchema,
  featureFormSchema,
  labelFormSchema,
  lineFormSchema,
  parseForm,
  releaseFormSchema,
  type CopyFields,
  type FilmInput,
  formValues,
  type FormState,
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

/** Find or create each film; returns film ids in the same order. */
async function upsertFilms(tx: Tx, details: FilmDetails[]): Promise<number[]> {
  const ids: number[] = [];
  for (const d of details) {
    const match = d.tmdbId
      ? eq(films.tmdbId, d.tmdbId)
      : and(
          isNull(films.tmdbId),
          eq(films.title, d.title),
          d.year === null ? isNull(films.year) : eq(films.year, d.year),
        );
    const [found] = await tx.select({ id: films.id }).from(films).where(match).limit(1);
    if (found) {
      ids.push(found.id);
      continue;
    }
    const [created] = await tx
      .insert(films)
      .values({
        tmdbId: d.tmdbId,
        title: d.title,
        originalTitle: d.originalTitle,
        year: d.year,
        directors: d.directors,
        runtime: d.runtime,
        posterUrl: d.posterUrl,
      })
      .returning({ id: films.id });
    ids.push(created.id);
  }
  return [...new Set(ids)];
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

      const filmIds = await upsertFilms(tx, details);
      await tx.insert(releaseFilms).values(
        filmIds.map((filmId, i) => ({ releaseId: id, filmId, position: i })),
      );

      if (!editingId && d.own) await insertCopy(tx, id, d);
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
