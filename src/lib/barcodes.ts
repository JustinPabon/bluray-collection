import "server-only";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { barcodeLookups, copies, labels, lines, releaseFilms, films, releases } from "@/db/schema";
import { resolveBarcode, type BarcodeStore, type KnownRelease } from "./upc";

const copyCount = sql<number>`(select count(*) from ${copies} where ${copies.releaseId} = ${releases.id})`;

function knownReleases() {
  return db
    .select({
      id: releases.id,
      title: releases.title,
      labelName: labels.name,
      lineName: lines.name,
      spineNumber: releases.spineNumber,
      hasSpineNumbers: lines.hasSpineNumbers,
      format: releases.format,
      copyCount,
    })
    .from(releases)
    .innerJoin(lines, eq(lines.id, releases.lineId))
    .innerJoin(labels, eq(labels.id, lines.labelId))
    .$dynamic();
}

const toKnown = (rows: Awaited<ReturnType<typeof knownReleases>>): KnownRelease[] =>
  rows.map((r) => ({ ...r, copyCount: Number(r.copyCount) }));

export const barcodeStore: BarcodeStore = {
  async findReleasesByUpc(variants) {
    return toKnown(await knownReleases().where(inArray(releases.upc, variants)).orderBy(asc(releases.id)));
  },

  async getCachedLookup(upc) {
    const [row] = await db.select().from(barcodeLookups).where(eq(barcodeLookups.upc, upc)).limit(1);
    return row ?? null;
  },

  async saveLookup(upc, hint) {
    const values = {
      source: "upcitemdb",
      found: hint !== null,
      title: hint?.title ?? null,
      brand: hint?.brand ?? null,
      fetchedAt: sql`(CURRENT_TIMESTAMP)`,
    };
    await db
      .insert(barcodeLookups)
      .values({ upc, ...values })
      .onConflictDoUpdate({ target: barcodeLookups.upc, set: values });
  },

  async lines() {
    return db
      .select({ lineId: lines.id, lineName: lines.name, labelName: labels.name })
      .from(lines)
      .innerJoin(labels, eq(labels.id, lines.labelId));
  },
};

export function lookupBarcode(code: string) {
  return resolveBarcode(code, barcodeStore);
}

/**
 * Releases with no barcode yet that match a search, so a scanned code can be attached to a
 * release that was added by hand. Matches the release title or any of its films' titles.
 */
export async function findReleasesWithoutUpc(query: string, limit = 8): Promise<KnownRelease[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  return toKnown(
    await knownReleases()
      .where(
        and(
          isNull(releases.upc),
          sql`(${releases.title} like ${like} escape '\\' or exists (
            select 1 from ${releaseFilms} join ${films} on ${films.id} = ${releaseFilms.filmId}
            where ${releaseFilms.releaseId} = ${releases.id}
              and (${films.title} like ${like} escape '\\' or ${films.originalTitle} like ${like} escape '\\')
          ))`,
        ),
      )
      .orderBy(asc(releases.title))
      .limit(limit),
  );
}
