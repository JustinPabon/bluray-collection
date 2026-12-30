import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { connection } from "next/server";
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
import type { CollectionFilters } from "./filters";
import type { SpineRelease } from "./spines";
import { fillMonths, toMonth } from "./stats";
import { editionText } from "./wishlist";

const copyCount = sql<number>`(select count(*) from ${copies} where ${copies.releaseId} = ${releases.id})`;

/** A release is wishlisted if it is on the wishlist itself, or one of its films is ("any edition will do"). */
const isWishlisted = sql<number>`exists (
  select 1 from ${wishlist}
  where ${wishlist.releaseId} = ${releases.id}
     or ${wishlist.filmId} in (select ${releaseFilms.filmId} from ${releaseFilms} where ${releaseFilms.releaseId} = ${releases.id})
)`;

function filmsForReleases(releaseIds: number[]) {
  if (releaseIds.length === 0) return Promise.resolve([]);
  return db
    .select({
      releaseId: releaseFilms.releaseId,
      discNumber: releaseFilms.discNumber,
      film: films,
    })
    .from(releaseFilms)
    .innerJoin(films, eq(films.id, releaseFilms.filmId))
    .where(inArray(releaseFilms.releaseId, releaseIds))
    .orderBy(asc(releaseFilms.position));
}

export async function listReleases(f: CollectionFilters) {
  await connection();

  const conds: SQL[] = [];
  if (f.labelId) conds.push(eq(lines.labelId, f.labelId));
  if (f.format) conds.push(eq(releases.format, f.format));
  if (f.edition) conds.push(eq(releases.editionType, f.edition));
  if (f.owned === "owned") conds.push(sql`${copyCount} > 0`);
  if (f.owned === "unowned") conds.push(sql`${copyCount} = 0`);
  if (f.q) {
    const like = `%${f.q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    conds.push(sql`(
      ${releases.title} like ${like} escape '\\'
      or ${releases.upc} = ${f.q}
      or exists (
        select 1 from ${releaseFilms} join ${films} on ${films.id} = ${releaseFilms.filmId}
        where ${releaseFilms.releaseId} = ${releases.id}
          and (${films.title} like ${like} escape '\\'
               or ${films.originalTitle} like ${like} escape '\\'
               or ${films.directors} like ${like} escape '\\')
      )
    )`);
  }
  if (f.tag) {
    conds.push(sql`exists (
      select 1 from ${copies}
        join ${copyTags} on ${copyTags.copyId} = ${copies.id}
        join ${tags} on ${tags.id} = ${copyTags.tagId}
      where ${copies.releaseId} = ${releases.id} and ${tags.name} = ${f.tag}
    )`);
  }

  const rows = await db
    .select({
      release: releases,
      lineName: lines.name,
      hasSpineNumbers: lines.hasSpineNumbers,
      labelName: labels.name,
      copyCount,
      wishlisted: isWishlisted,
    })
    .from(releases)
    .innerJoin(lines, eq(lines.id, releases.lineId))
    .innerJoin(labels, eq(labels.id, lines.labelId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(
      asc(labels.name),
      asc(lines.name),
      sql`${releases.spineNumber} is null`,
      asc(releases.spineNumber),
      asc(releases.title),
    );

  const filmRows = await filmsForReleases(rows.map((r) => r.release.id));
  const filmsByRelease = new Map<number, (typeof filmRows)[number]["film"][]>();
  for (const fr of filmRows) {
    const list = filmsByRelease.get(fr.releaseId) ?? [];
    list.push(fr.film);
    filmsByRelease.set(fr.releaseId, list);
  }

  return rows.map((r) => ({
    ...r,
    copyCount: Number(r.copyCount),
    wishlisted: Boolean(Number(r.wishlisted)),
    films: filmsByRelease.get(r.release.id) ?? [],
  }));
}
export type ReleaseListItem = Awaited<ReturnType<typeof listReleases>>[number];

export async function getRelease(id: number) {
  await connection();

  const [row] = await db
    .select({ release: releases, line: lines, label: labels })
    .from(releases)
    .innerJoin(lines, eq(lines.id, releases.lineId))
    .innerJoin(labels, eq(labels.id, lines.labelId))
    .where(eq(releases.id, id))
    .limit(1);
  if (!row) return null;

  const [filmRows, featureRows, copyRows] = await Promise.all([
    filmsForReleases([id]),
    db.select().from(features).where(eq(features.releaseId, id)).orderBy(asc(features.id)),
    db.select().from(copies).where(eq(copies.releaseId, id)).orderBy(asc(copies.id)),
  ]);

  const tagRows = copyRows.length
    ? await db
        .select({ copyId: copyTags.copyId, name: tags.name })
        .from(copyTags)
        .innerJoin(tags, eq(tags.id, copyTags.tagId))
        .where(
          inArray(
            copyTags.copyId,
            copyRows.map((c) => c.id),
          ),
        )
        .orderBy(asc(tags.name))
    : [];

  return {
    ...row,
    films: filmRows.map((f) => ({ ...f.film, discNumber: f.discNumber })),
    features: featureRows,
    copies: copyRows.map((c) => ({
      ...c,
      tags: tagRows.filter((t) => t.copyId === c.id).map((t) => t.name),
    })),
  };
}
export type ReleaseDetail = NonNullable<Awaited<ReturnType<typeof getRelease>>>;

/** Labels with their lines, for <select>s and the Labels page. */
export async function getLabelsWithLines() {
  await connection();
  const rows = await db
    .select({ label: labels, line: lines })
    .from(labels)
    .leftJoin(lines, eq(lines.labelId, labels.id))
    .orderBy(asc(labels.name), asc(lines.name));

  const byLabel = new Map<number, { label: typeof labels.$inferSelect; lines: (typeof lines.$inferSelect)[] }>();
  for (const r of rows) {
    const entry = byLabel.get(r.label.id) ?? { label: r.label, lines: [] };
    if (r.line) entry.lines.push(r.line);
    byLabel.set(r.label.id, entry);
  }
  return [...byLabel.values()];
}
export type LabelWithLines = Awaited<ReturnType<typeof getLabelsWithLines>>[number];

export async function getAllTags() {
  await connection();
  return db.select().from(tags).orderBy(asc(tags.name));
}

/**
 * Tag names for the tags input's suggestions, most-used first. Only tags still on at least one copy,
 * so a tag that was a typo and has since been corrected isn't offered again.
 */
export async function getTagSuggestions(): Promise<string[]> {
  await connection();
  const uses = sql<number>`count(${copyTags.copyId})`;
  const rows = await db
    .select({ name: tags.name })
    .from(tags)
    .innerJoin(copyTags, eq(copyTags.tagId, tags.id))
    .groupBy(tags.id)
    .orderBy(desc(uses), asc(tags.name));
  return rows.map((r) => r.name);
}

/** Every spine-numbered line with its numbered releases, for the spine tracker. */
export async function getSpineLines() {
  await connection();
  const [lineRows, releaseRows] = await Promise.all([
    db
      .select({ line: lines, labelName: labels.name })
      .from(lines)
      .innerJoin(labels, eq(labels.id, lines.labelId))
      .where(eq(lines.hasSpineNumbers, true))
      .orderBy(asc(labels.name), asc(lines.name)),
    db
      .select({
        id: releases.id,
        lineId: releases.lineId,
        spine: releases.spineNumber,
        title: releases.title,
        copyCount,
        wishlisted: isWishlisted,
      })
      .from(releases)
      .innerJoin(lines, eq(lines.id, releases.lineId))
      .where(and(eq(lines.hasSpineNumbers, true), isNotNull(releases.spineNumber))),
  ]);

  const byLine = new Map<number, SpineRelease[]>();
  for (const r of releaseRows) {
    const list = byLine.get(r.lineId) ?? [];
    list.push({
      id: r.id,
      spine: r.spine!,
      title: r.title,
      owned: Number(r.copyCount) > 0,
      wishlisted: Boolean(Number(r.wishlisted)),
    });
    byLine.set(r.lineId, list);
  }
  return lineRows.map((r) => ({ ...r, releases: byLine.get(r.line.id) ?? [] }));
}

/** Totals and breakdowns over owned copies, for the Stats page. */
export async function getStats() {
  await connection();

  const copyN = sql<number>`count(${copies.id})`;
  const spent = sql<number>`coalesce(sum(${copies.pricePaid}), 0)`;
  const month = sql<string>`substr(${copies.acquiredOn}, 1, 7)`;
  // acquired_on is a YYYY-MM-DD date input, but don't trust older rows blindly.
  const hasMonth = sql`${copies.acquiredOn} glob '[0-9][0-9][0-9][0-9]-[0-1][0-9]*'`;
  const byCopies = [desc(copyN)];

  const [[totals], [filmTotal], byLabel, byFormat, byEdition, byMonth] = await Promise.all([
    db
      .select({
        copies: copyN,
        releases: sql<number>`count(distinct ${copies.releaseId})`,
        spent,
        priced: sql<number>`count(${copies.pricePaid})`,
        dated: sql<number>`count(case when ${hasMonth} then 1 end)`,
      })
      .from(copies),
    db
      .select({ films: sql<number>`count(distinct ${releaseFilms.filmId})` })
      .from(releaseFilms)
      .where(sql`${releaseFilms.releaseId} in (select ${copies.releaseId} from ${copies})`),
    db
      .select({ id: labels.id, name: labels.name, copies: copyN, spent })
      .from(copies)
      .innerJoin(releases, eq(releases.id, copies.releaseId))
      .innerJoin(lines, eq(lines.id, releases.lineId))
      .innerJoin(labels, eq(labels.id, lines.labelId))
      .groupBy(labels.id)
      .orderBy(...byCopies, asc(labels.name)),
    db
      .select({ name: releases.format, copies: copyN, spent })
      .from(copies)
      .innerJoin(releases, eq(releases.id, copies.releaseId))
      .groupBy(releases.format)
      .orderBy(...byCopies, asc(releases.format)),
    db
      .select({ name: releases.editionType, copies: copyN, spent })
      .from(copies)
      .innerJoin(releases, eq(releases.id, copies.releaseId))
      .groupBy(releases.editionType)
      .orderBy(...byCopies, asc(releases.editionType)),
    db.select({ month, copies: copyN, spent }).from(copies).where(hasMonth).groupBy(month),
  ]);

  const num = <T extends { copies: number; spent: number }>(rows: T[]) =>
    rows.map((r) => ({ ...r, copies: Number(r.copies), spent: Number(r.spent) }));

  return {
    copies: Number(totals.copies),
    releases: Number(totals.releases),
    films: Number(filmTotal.films),
    spent: Number(totals.spent),
    priced: Number(totals.priced),
    dated: Number(totals.dated),
    byLabel: num(byLabel),
    byFormat: num(byFormat),
    byEdition: num(byEdition),
    months: fillMonths(num(byMonth), toMonth(new Date())),
  };
}
export type Stats = Awaited<ReturnType<typeof getStats>>;

const editionColumns = {
  labelName: labels.name,
  lineName: lines.name,
  hasSpineNumbers: lines.hasSpineNumbers,
  spineNumber: releases.spineNumber,
  format: releases.format,
  editionType: releases.editionType,
};

/** Films on one release, as a subquery. */
const filmIdsOn = (releaseId: number) =>
  db.select({ id: releaseFilms.filmId }).from(releaseFilms).where(eq(releaseFilms.releaseId, releaseId));

/** Every catalogued edition of the given films, with whether a copy is owned. */
function editionsOfFilms(filmIds: number[]) {
  if (filmIds.length === 0) return Promise.resolve([]);
  return db
    .select({ filmId: releaseFilms.filmId, id: releases.id, title: releases.title, copyCount, ...editionColumns })
    .from(releaseFilms)
    .innerJoin(releases, eq(releases.id, releaseFilms.releaseId))
    .innerJoin(lines, eq(lines.id, releases.lineId))
    .innerJoin(labels, eq(labels.id, lines.labelId))
    .where(inArray(releaseFilms.filmId, filmIds))
    .orderBy(asc(labels.name), asc(lines.name), asc(releases.id));
}

/**
 * The wishlist, most wanted first. With `releaseId`, only entries that release would satisfy: the release itself,
 * or one of its films ("any edition will do").
 */
export async function getWishlist(releaseId?: number) {
  await connection();
  const rows = await db
    .select({ wish: wishlist, release: releases, line: lines, label: labels, film: films })
    .from(wishlist)
    .leftJoin(releases, eq(releases.id, wishlist.releaseId))
    .leftJoin(lines, eq(lines.id, releases.lineId))
    .leftJoin(labels, eq(labels.id, lines.labelId))
    .leftJoin(films, eq(films.id, wishlist.filmId))
    .where(
      releaseId ? or(eq(wishlist.releaseId, releaseId), inArray(wishlist.filmId, filmIdsOn(releaseId))) : undefined,
    )
    .orderBy(asc(wishlist.priority), sql`coalesce(${releases.title}, ${films.title}) collate nocase`, asc(wishlist.id));

  const releaseIds = rows.flatMap((r) => (r.release ? [r.release.id] : []));
  const [releaseFilmRows, editionRows, ownedRows] = await Promise.all([
    filmsForReleases(releaseIds),
    editionsOfFilms(rows.flatMap((r) => (r.film ? [r.film.id] : []))),
    releaseIds.length
      ? db.selectDistinct({ id: copies.releaseId }).from(copies).where(inArray(copies.releaseId, releaseIds))
      : [],
  ]);
  const ownedReleases = new Set(ownedRows.map((r) => r.id));

  return rows.flatMap(({ wish, release, line, label, film }) => {
    const base = { id: wish.id, targetPrice: wish.targetPrice, priority: wish.priority, notes: wish.notes };
    if (release && line && label) {
      const onRelease = releaseFilmRows.filter((f) => f.releaseId === release.id).map((f) => f.film);
      return {
        ...base,
        kind: "release" as const,
        releaseId: release.id,
        title: release.title,
        year: onRelease[0]?.year ?? null,
        posterUrl: onRelease.find((f) => f.posterUrl)?.posterUrl ?? null,
        detail: editionText({ ...release, labelName: label.name, lineName: line.name, hasSpineNumbers: line.hasSpineNumbers }),
        isOop: release.isOop,
        owned: ownedReleases.has(release.id),
        editions: [],
      };
    }
    if (!film) return [];
    const editions = editionRows
      .filter((e) => e.filmId === film.id)
      .map((e) => ({ id: e.id, title: e.title, text: editionText(e), owned: Number(e.copyCount) > 0 }));
    return {
      ...base,
      kind: "film" as const,
      releaseId: null,
      title: film.title,
      year: film.year,
      posterUrl: film.posterUrl,
      detail: "Any edition",
      isOop: false,
      owned: editions.some((e) => e.owned),
      editions,
    };
  });
}
export type WishItem = Awaited<ReturnType<typeof getWishlist>>[number];

/** An "any edition" wish and its film, to prefill the add-release form. Null for release wishes. */
export async function getFilmWish(wishId: number) {
  await connection();
  const [row] = await db
    .select({ wish: wishlist, film: films })
    .from(wishlist)
    .innerJoin(films, eq(films.id, wishlist.filmId))
    .where(eq(wishlist.id, wishId))
    .limit(1);
  return row ?? null;
}

/** Watches, newest first; with `releaseId`, only of films on that release (from any copy). */
export async function getWatches(releaseId?: number) {
  await connection();
  const rows = await db
    .select({
      watch: watches,
      filmTitle: films.title,
      filmYear: films.year,
      posterUrl: films.posterUrl,
      release: { id: releases.id, title: releases.title },
    })
    .from(watches)
    .innerJoin(films, eq(films.id, watches.filmId))
    .leftJoin(copies, eq(copies.id, watches.copyId))
    .leftJoin(releases, eq(releases.id, copies.releaseId))
    .where(releaseId ? inArray(watches.filmId, filmIdsOn(releaseId)) : undefined)
    .orderBy(desc(watches.watchedOn), desc(watches.id));
  return rows.map(({ watch, ...rest }) => ({ ...watch, ...rest }));
}
export type WatchItem = Awaited<ReturnType<typeof getWatches>>[number];

/** Films you can log a watch of, each with the copies it could have been watched from. */
export async function getWatchableFilms(releaseId?: number) {
  await connection();
  const inScope = releaseId ? inArray(films.id, filmIdsOn(releaseId)) : undefined;
  const [filmRows, copyRows] = await Promise.all([
    db
      .select({ id: films.id, title: films.title, year: films.year })
      .from(films)
      .where(inScope)
      .orderBy(sql`${films.title} collate nocase`, asc(films.year)),
    db
      .select({
        filmId: releaseFilms.filmId,
        id: copies.id,
        releaseId: releases.id,
        title: releases.title,
        acquiredOn: copies.acquiredOn,
        ...editionColumns,
      })
      .from(copies)
      .innerJoin(releases, eq(releases.id, copies.releaseId))
      .innerJoin(releaseFilms, eq(releaseFilms.releaseId, releases.id))
      .innerJoin(films, eq(films.id, releaseFilms.filmId))
      .innerJoin(lines, eq(lines.id, releases.lineId))
      .innerJoin(labels, eq(labels.id, lines.labelId))
      .where(inScope)
      .orderBy(asc(copies.id)),
  ]);
  const byFilm = new Map<number, { id: number; releaseId: number; text: string }[]>();
  for (const c of copyRows) {
    const list = byFilm.get(c.filmId) ?? [];
    const acquired = c.acquiredOn ? ` (acquired ${c.acquiredOn})` : "";
    list.push({ id: c.id, releaseId: c.releaseId, text: `${c.title}, ${editionText(c)}${acquired}` });
    byFilm.set(c.filmId, list);
  }
  return filmRows.map((f) => ({ ...f, copies: byFilm.get(f.id) ?? [] }));
}
export type WatchableFilm = Awaited<ReturnType<typeof getWatchableFilms>>[number];

/** Films on a release you own a copy of that have never been logged as watched, plus the owned-film total. */
export async function getUnwatchedFilms() {
  await connection();
  const rows = await db
    .select({
      film: films,
      releaseId: releases.id,
      releaseTitle: releases.title,
      watched: sql<number>`exists (select 1 from ${watches} where ${watches.filmId} = ${films.id})`,
      ...editionColumns,
    })
    .from(films)
    .innerJoin(releaseFilms, eq(releaseFilms.filmId, films.id))
    .innerJoin(releases, eq(releases.id, releaseFilms.releaseId))
    .innerJoin(lines, eq(lines.id, releases.lineId))
    .innerJoin(labels, eq(labels.id, lines.labelId))
    .where(sql`${copyCount} > 0`)
    .orderBy(sql`${films.title} collate nocase`, asc(films.year), asc(releases.id));

  type Entry = { film: typeof films.$inferSelect; editions: { id: number; title: string; text: string }[] };
  const unwatched = new Map<number, Entry>();
  for (const r of rows) {
    if (Number(r.watched)) continue;
    const entry = unwatched.get(r.film.id) ?? { film: r.film, editions: [] };
    entry.editions.push({ id: r.releaseId, title: r.releaseTitle, text: editionText(r) });
    unwatched.set(r.film.id, entry);
  }
  return { ownedFilms: new Set(rows.map((r) => r.film.id)).size, films: [...unwatched.values()] };
}
