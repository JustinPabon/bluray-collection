import { z } from "zod";
import { CONDITIONS, EDITION_TYPES, FEATURE_KINDS, FORMATS, REGIONS } from "@/db/schema";
import { normalizeUpc } from "./upc";
import { MAX_RATING } from "./watches";
import { DEFAULT_PRIORITY, PRIORITIES } from "./wishlist";

/** Trim strings and turn empty form fields into undefined. */
const blank = (v: unknown) => {
  if (typeof v !== "string") return v;
  const t = v.trim();
  return t === "" ? undefined : t;
};

const optText = (max = 500) => z.preprocess(blank, z.string().max(max).optional());
const optPositiveInt = z.preprocess(
  blank,
  z.coerce.number().int("Must be a whole number").positive("Must be positive").optional(),
);
const optDate = z.preprocess(
  blank,
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").optional(),
);
const optMoney = z.preprocess(
  blank,
  z.coerce.number("Must be a number").nonnegative("Can't be negative").max(100000).optional(),
);
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());
const optEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(blank, z.enum(values).optional());

export const filmInputSchema = z.object({
  tmdbId: z.number().int().positive().nullable(),
  title: z.string().trim().min(1, "Film title is required").max(300),
  year: z.number().int().min(1870).max(2100).nullable(),
  originalTitle: z.string().max(300).nullable().optional(),
  posterUrl: z.url().nullable().optional(),
});
export type FilmInput = z.infer<typeof filmInputSchema>;

const filmsField = z.preprocess(
  (v) => {
    if (typeof v !== "string" || v === "") return [];
    try {
      return JSON.parse(v);
    } catch {
      return null;
    }
  },
  z.array(filmInputSchema, "Invalid film list").min(1, "Add at least one film"),
);

export const copyFieldsSchema = z.object({
  acquiredOn: optDate,
  pricePaid: optMoney,
  store: optText(200),
  condition: optEnum(CONDITIONS),
  hasSlipcover: checkbox,
  isSealed: checkbox,
  location: optText(200),
  notes: optText(2000),
  tags: z.preprocess(
    (v) =>
      typeof v === "string"
        ? [...new Set(v.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))]
        : [],
    z.array(z.string().max(50)),
  ),
});
export type CopyFields = z.infer<typeof copyFieldsSchema>;

export const wishFieldsSchema = z.object({
  targetPrice: optMoney,
  priority: z.preprocess(
    blank,
    z.coerce.number("Choose a priority").int().min(1).max(PRIORITIES.length).default(DEFAULT_PRIORITY),
  ),
  notes: optText(2000),
});
export type WishFields = z.infer<typeof wishFieldsSchema>;

export const releaseFormSchema = z
  .object({
    lineId: z.coerce.number("Choose a line").int().positive("Choose a line"),
    spineNumber: optPositiveInt,
    title: z.preprocess(blank, z.string("Title is required").max(300)),
    releaseDate: optDate,
    format: z.enum(FORMATS),
    region: optEnum(REGIONS),
    editionType: z.enum(EDITION_TYPES),
    limitedQty: optPositiveInt,
    upc: z.preprocess(
      // Store the canonical spelling (a 13-digit EAN with a leading 0 becomes the 12-digit UPC-A).
      (v) => (typeof v === "string" ? blank(normalizeUpc(v) ?? v.replace(/[\s-]/g, "")) : v),
      z.string().regex(/^\d{8,14}$/, "UPC/EAN should be 8–14 digits").optional(),
    ),
    transferNotes: optText(2000),
    isOop: checkbox,
    films: filmsField,
    own: checkbox,
    /** Without a copy: put the release on the wishlist. */
    wish: checkbox,
  })
  .and(copyFieldsSchema)
  .and(wishFieldsSchema);
export type ReleaseForm = z.infer<typeof releaseFormSchema>;

export const featureFormSchema = z.object({
  kind: z.enum(FEATURE_KINDS),
  description: z.preprocess(blank, z.string("Description is required").max(500)),
  contributor: optText(200),
});

export const labelFormSchema = z.object({
  name: z.preprocess(blank, z.string("Name is required").max(100)),
  country: optText(50),
  // http(s) only: the labels page renders this as a link, and z.url() alone would accept javascript: URLs.
  website: z.preprocess(blank, z.url({ protocol: /^https?$/, error: "Must be an http(s) URL" }).optional()),
});

export const lineFormSchema = z.object({
  labelId: z.coerce.number().int().positive("Choose a label"),
  name: z.preprocess(blank, z.string("Name is required").max(100)),
  hasSpineNumbers: checkbox,
});

/** Wishlisting films directly, when any edition will do. */
export const wishFilmsSchema = wishFieldsSchema.extend({ films: filmsField });

export const watchFieldsSchema = z.object({
  watchedOn: z.preprocess(blank, z.iso.date("Enter a date")),
  rating: z.preprocess(blank, z.coerce.number("Choose a rating").int().min(1).max(MAX_RATING).optional()),
  copyId: optPositiveInt,
  notes: optText(2000),
});
export type WatchFields = z.infer<typeof watchFieldsSchema>;

export const newWatchSchema = watchFieldsSchema.extend({
  filmId: z.coerce.number("Choose a film").int().positive("Choose a film"),
});

export type FieldErrors = Record<string, string>;
/**
 * `values` echoes the submitted fields back so a failed submit doesn't wipe the form (React resets forms after actions).
 * `attempt` counts submits, for forms with controlled selects: keying on it remounts them even when the same
 * failure comes back twice, where React's reset would otherwise leave the select blank.
 */
export type FormState = { errors: FieldErrors; message?: string; values?: Record<string, string>; attempt?: number };

export function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData) if (typeof v === "string" && !k.startsWith("$ACTION")) out[k] = v;
  return out;
}

/** Parse FormData with a schema; returns data or a field → first-error map. */
export function parseForm<S extends z.ZodType>(
  schema: S,
  formData: FormData,
): { ok: true; data: z.infer<S> } | { ok: false; errors: FieldErrors } {
  const result = schema.safeParse(Object.fromEntries(formData));
  if (result.success) return { ok: true, data: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "_form");
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}
