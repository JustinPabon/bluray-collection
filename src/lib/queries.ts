import "server-only";
import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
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
} from "@/db/schema";
import type { CollectionFilters } from "./filters";

const copyCount = sql<number>`(select count(*) from ${copies} where ${copies.releaseId} = ${releases.id})`;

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
