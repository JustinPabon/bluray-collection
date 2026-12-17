import { EDITION_TYPES, FORMATS } from "@/db/schema";

export type CollectionFilters = {
  q?: string;
  labelId?: number;
  format?: (typeof FORMATS)[number];
  edition?: (typeof EDITION_TYPES)[number];
  tag?: string;
  owned?: "owned" | "unowned";
};

/** Turn raw searchParams into validated filters, dropping anything unrecognized. */
export function parseFilters(
  sp: Record<string, string | string[] | undefined>,
): CollectionFilters {
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const labelId = Number(one("label"));
  const format = one("format");
  const edition = one("edition");
  const owned = one("owned");
  return {
    q: one("q"),
    labelId: Number.isInteger(labelId) && labelId > 0 ? labelId : undefined,
    format: FORMATS.find((f) => f === format),
    edition: EDITION_TYPES.find((e) => e === edition),
    tag: one("tag")?.toLowerCase(),
    owned: owned === "owned" || owned === "unowned" ? owned : undefined,
  };
}
