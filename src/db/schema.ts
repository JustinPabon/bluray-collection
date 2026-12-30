import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const FORMATS = ["BD", "4K", "4K+BD", "DVD", "BD+DVD"] as const;
export const REGIONS = ["A", "B", "C", "AB", "free"] as const;
export const EDITION_TYPES = [
  "standard",
  "limited",
  "steelbook",
  "box set",
] as const;
export const CONDITIONS = ["mint", "good", "fair", "poor"] as const;
export const FEATURE_KINDS = [
  "commentary",
  "documentary",
  "interview",
  "short film",
  "booklet",
  "poster",
  "art cards",
  "other",
] as const;

const createdAt = () =>
  text("created_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`);

/** A film, independent of any disc it appears on. Usually sourced from TMDB. */
export const films = sqliteTable("films", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tmdbId: integer("tmdb_id").unique(),
  title: text("title").notNull(),
  originalTitle: text("original_title"),
  year: integer("year"),
  directors: text("directors", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'`),
  runtime: integer("runtime"),
  posterUrl: text("poster_url"),
  createdAt: createdAt(),
});

/** A publisher, e.g. Criterion, Arrow, Vinegar Syndrome. */
export const labels = sqliteTable("labels", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  country: text("country"),
  website: text("website"),
});

/** A product line within a label, e.g. "Arrow Video" vs. "Arrow Academy". Spine numbers are scoped to a line. */
export const lines = sqliteTable(
  "lines",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    labelId: integer("label_id")
      .notNull()
      .references(() => labels.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    hasSpineNumbers: integer("has_spine_numbers", { mode: "boolean" })
      .notNull()
      .default(false),
  },
  (t) => [index("lines_label_idx").on(t.labelId)],
);

/** A specific product: one edition from one line. Not unique on spine — reissues (e.g. a 4K upgrade) often keep the spine. */
export const releases = sqliteTable(
  "releases",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    lineId: integer("line_id")
      .notNull()
      .references(() => lines.id, { onDelete: "restrict" }),
    spineNumber: integer("spine_number"),
    title: text("title").notNull(),
    releaseDate: text("release_date"),
    format: text("format", { enum: FORMATS }).notNull().default("BD"),
    region: text("region", { enum: REGIONS }),
    editionType: text("edition_type", { enum: EDITION_TYPES })
      .notNull()
      .default("standard"),
    limitedQty: integer("limited_qty"),
    upc: text("upc"),
    transferNotes: text("transfer_notes"),
    isOop: integer("is_oop", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("releases_line_spine_idx").on(t.lineId, t.spineNumber),
    index("releases_upc_idx").on(t.upc),
  ],
);

/** Films on a release. Many-to-many: box sets hold many films; a film can be released by many labels. */
export const releaseFilms = sqliteTable(
  "release_films",
  {
    releaseId: integer("release_id")
      .notNull()
      .references(() => releases.id, { onDelete: "cascade" }),
    filmId: integer("film_id")
      .notNull()
      .references(() => films.id, { onDelete: "cascade" }),
    discNumber: integer("disc_number"),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.releaseId, t.filmId] }),
    index("release_films_film_idx").on(t.filmId),
  ],
);

export const features = sqliteTable(
  "features",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    releaseId: integer("release_id")
      .notNull()
      .references(() => releases.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: FEATURE_KINDS }).notNull(),
    description: text("description").notNull(),
    contributor: text("contributor"),
  },
  (t) => [index("features_release_idx").on(t.releaseId)],
);

/** A physical disc I own. Separate from Release so I can own two copies, or wishlist a release I don't own. */
export const copies = sqliteTable(
  "copies",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    releaseId: integer("release_id")
      .notNull()
      .references(() => releases.id, { onDelete: "cascade" }),
    acquiredOn: text("acquired_on"),
    pricePaid: real("price_paid"),
    store: text("store"),
    condition: text("condition", { enum: CONDITIONS }),
    hasSlipcover: integer("has_slipcover", { mode: "boolean" })
      .notNull()
      .default(false),
    isSealed: integer("is_sealed", { mode: "boolean" }).notNull().default(false),
    location: text("location"),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("copies_release_idx").on(t.releaseId)],
);

/** Points at a specific release, or at a film when any edition will do. */
export const wishlist = sqliteTable("wishlist", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  releaseId: integer("release_id").references(() => releases.id, {
    onDelete: "cascade",
  }),
  filmId: integer("film_id").references(() => films.id, {
    onDelete: "cascade",
  }),
  targetPrice: real("target_price"),
  priority: integer("priority").notNull().default(3),
  notes: text("notes"),
  createdAt: createdAt(),
});

export const tags = sqliteTable("tags", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
});

export const copyTags = sqliteTable(
  "copy_tags",
  {
    copyId: integer("copy_id")
      .notNull()
      .references(() => copies.id, { onDelete: "cascade" }),
    tagId: integer("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.copyId, t.tagId] })],
);

/** One viewing of a film, optionally from a copy I own. */
export const watches = sqliteTable("watches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  filmId: integer("film_id")
    .notNull()
    .references(() => films.id, { onDelete: "cascade" }),
  copyId: integer("copy_id").references(() => copies.id, {
    onDelete: "set null",
  }),
  watchedOn: text("watched_on").notNull(),
  /** Half-stars, 1–10. */
  rating: integer("rating"),
  notes: text("notes"),
});

/**
 * Remote UPC lookups (UPCitemdb), hits and misses, so a re-scan doesn't spend the free tier's daily quota.
 * A barcode you confirm is stored on releases.upc instead; that is checked first and needs no cache.
 */
export const barcodeLookups = sqliteTable("barcode_lookups", {
  upc: text("upc").primaryKey(),
  source: text("source").notNull(),
  found: integer("found", { mode: "boolean" }).notNull(),
  title: text("title"),
  brand: text("brand"),
  fetchedAt: text("fetched_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
});

export type Film = typeof films.$inferSelect;
export type Label = typeof labels.$inferSelect;
export type Line = typeof lines.$inferSelect;
export type Release = typeof releases.$inferSelect;
export type Copy = typeof copies.$inferSelect;
export type Watch = typeof watches.$inferSelect;
export type Feature = typeof features.$inferSelect;
