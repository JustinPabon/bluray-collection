/**
 * Barcode handling for the scan flow: normalizing UPC/EAN codes, the UPCitemdb client,
 * guessing release fields from a retail product title, and the lookup order.
 *
 * Nothing here touches the database: `resolveBarcode` takes its storage as arguments,
 * so the resolution order can be unit-tested with fakes.
 */

import { EDITION_TYPES, FORMATS } from "@/db/schema";

// ---------------------------------------------------------------------------
// Codes

/**
 * Canonical form of a scanned or typed code: digits only, 8–14 long.
 * A UPC-A (12 digits) is the same product as the EAN-13 with a leading 0, and as the
 * GTIN-14 with two leading 0s, so those are stored as the 12-digit UPC-A.
 */
export function normalizeUpc(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, "");
  if (!/^\d{8,14}$/.test(digits)) return null;
  if (digits.length === 14 && digits.startsWith("00")) return digits.slice(2);
  if (digits.length === 13 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

/** Every spelling of the same code a release might have been saved with before normalization. */
export function upcVariants(upc: string): string[] {
  const out = new Set([upc]);
  if (upc.length === 12) {
    out.add("0" + upc);
    out.add("00" + upc);
  }
  return [...out];
}

/** GS1 mod-10 check digit, for UPC-A, EAN-13, EAN-8 and GTIN-14. (UPC-E uses a different scheme, so 8-digit codes may be either.) */
export function hasValidCheckDigit(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  const sum = digits
    .reverse()
    .reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

// ---------------------------------------------------------------------------
// UPCitemdb

export type ProductHint = { title: string; brand: string | null };

export class UpcRateLimitError extends Error {
  constructor() {
    super("UPCitemdb rate limit reached");
  }
}

/** First item of a UPCitemdb lookup response, or null if it found nothing. */
export function parseUpcItemDb(json: unknown): ProductHint | null {
  const items = (json as { items?: { title?: unknown; brand?: unknown }[] })?.items;
  if (!Array.isArray(items)) return null;
  const item = items.find((i) => typeof i?.title === "string" && i.title.trim());
  if (!item) return null;
  const brand = typeof item.brand === "string" && item.brand.trim() ? item.brand.trim() : null;
  return { title: (item.title as string).trim(), brand };
}

/**
 * Look a code up on UPCitemdb. Without UPCITEMDB_USER_KEY this uses the free trial
 * endpoint (about 100 lookups a day per IP, and a few per minute).
 * Returns null when UPCitemdb doesn't know the code; throws on rate limits and outages.
 */
export async function lookupUpcItemDb(upc: string, fetchImpl: typeof fetch = fetch): Promise<ProductHint | null> {
  // Lets the e2e suite (or an offline setup) skip the network; every code then reads as unknown.
  if (process.env.UPCITEMDB_DISABLED) return null;
  const key = process.env.UPCITEMDB_USER_KEY;
  const url = new URL(`https://api.upcitemdb.com/prod/${key ? "v1" : "trial"}/lookup`);
  url.searchParams.set("upc", upc);
  const headers: Record<string, string> = { accept: "application/json" };
  if (key) {
    headers.user_key = key;
    headers.key_type = "3scale";
  }

  const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(8000) });
  if (res.status === 429) throw new UpcRateLimitError();
  // UPCitemdb answers 400 INVALID_UPC for codes it can't parse; treat that as "not found".
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) throw new Error(`UPCitemdb lookup failed: ${res.status}`);
  return parseUpcItemDb(await res.json());
}

// ---------------------------------------------------------------------------
// Guessing release fields from a retail title

export type LineOption = { lineId: number; lineName: string; labelName: string };

export type ReleaseGuess = {
  /** Best guess at the film title, for the TMDB search box and the release title. */
  title: string;
  year: number | null;
  format: (typeof FORMATS)[number] | null;
  editionType: (typeof EDITION_TYPES)[number] | null;
  lineId: number | null;
};

const FORMAT_WORDS =
  /\b(4k|uhd|ultra[\s-]?hd|blu[\s-]?ray|bd|dvd|hd|digital( copy| code)?|region [a-c0-9]|region free|widescreen|full ?screen)\b/i;
const NOISE_IN_BRACKETS =
  /\b(4k|uhd|ultra|blu|dvd|digital|region|widescreen|edition|limited|steelbook|collector|special|anniversary|restored|restoration|remaster|disc|import|slipcover|combo|pack|set|criterion|collection|arrow|vinegar|shout|scream|eureka|radiance|masters of cinema|kino|severin|indicator)\b/i;

function guessFormat(text: string): ReleaseGuess["format"] {
  const fourK = /\b(4k|uhd|ultra[\s-]?hd)\b/i.test(text);
  const bd = /\bblu[\s-]?ray\b/i.test(text);
  const dvd = /\bdvd\b/i.test(text);
  if (fourK) return bd ? "4K+BD" : "4K";
  if (bd) return dvd ? "BD+DVD" : "BD";
  if (dvd) return "DVD";
  return null;
}

function guessEdition(text: string): ReleaseGuess["editionType"] {
  if (/\bsteel ?book\b/i.test(text)) return "steelbook";
  if (/\bbox(ed)? ?set\b/i.test(text)) return "box set";
  if (/\blimited\b/i.test(text)) return "limited";
  return null;
}

/** Match a line by its name, else a label (taking its line of the same name, or its only line). Longest name wins. */
function guessLine(text: string, lines: LineOption[]): number | null {
  const hay = text.toLowerCase();
  const byLength = <T>(xs: T[], name: (x: T) => string) => [...xs].sort((a, b) => name(b).length - name(a).length);

  const line = byLength(lines, (l) => l.lineName).find((l) => hay.includes(l.lineName.toLowerCase()));
  if (line) return line.lineId;

  const label = byLength(lines, (l) => l.labelName).find((l) => hay.includes(l.labelName.toLowerCase()));
  if (!label) return null;
  const ofLabel = lines.filter((l) => l.labelName === label.labelName);
  return (ofLabel.find((l) => l.lineName === l.labelName) ?? (ofLabel.length === 1 ? ofLabel[0] : null))?.lineId ?? null;
}

function cleanTitle(title: string, lines: LineOption[]): { title: string; year: number | null } {
  let t = title;
  let year: number | null = null;

  // "(1977)" is the film's year; take it and drop it.
  t = t.replace(/[([]\s*((?:18|19|20)\d{2})\s*[)\]]/, (_, y) => {
    year = Number(y);
    return " ";
  });
  // Bracketed groups about the product rather than the film: "(4K Ultra HD + Blu-ray)", "[Limited Edition]".
  t = t.replace(/[([][^()[\]]*[)\]]/g, (group) => (NOISE_IN_BRACKETS.test(group) ? " " : group));
  // Label and line names anywhere in the title, e.g. "The Criterion Collection".
  const names = [...new Set(lines.flatMap((l) => [l.lineName, l.labelName]))].sort((a, b) => b.length - a.length);
  for (const name of names) {
    t = t.replace(new RegExp(`\\b(the\\s+)?${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), " ");
  }
  // A trailing " - Blu-ray", ", 4K UHD" or "Blu-ray + DVD" tail.
  t = t.replace(new RegExp(`[\\s,:/+–—-]*(${FORMAT_WORDS.source}[\\s,+/&-]*)+$`, "i"), " ");
  t = t.replace(/\b(limited|special|collector'?s|deluxe|anniversary)\s+edition\b/gi, " ");
  t = t.replace(/\bsteel ?book\b/gi, " ");

  t = t
    .replace(/\s+/g, " ")
    .replace(/^[\s,:/+–—-]+|[\s,:/+–—-]+$/g, "")
    .trim();
  return { title: t || title.trim(), year };
}

/** Turn a retail product title (as UPC databases word them) into release-form defaults. */
export function guessFromProduct(hint: ProductHint, lines: LineOption[]): ReleaseGuess {
  const text = `${hint.brand ?? ""} ${hint.title}`;
  const { title, year } = cleanTitle(hint.title, lines);
  return {
    title,
    year,
    format: guessFormat(hint.title),
    editionType: guessEdition(hint.title),
    lineId: guessLine(text, lines),
  };
}

// ---------------------------------------------------------------------------
// Resolution order

export type KnownRelease = {
  id: number;
  title: string;
  labelName: string;
  lineName: string;
  spineNumber: number | null;
  hasSpineNumbers: boolean;
  format: string;
  copyCount: number;
};

export type CachedLookup = { found: boolean; title: string | null; brand: string | null; fetchedAt: string };

export type ScanResult =
  | { status: "invalid"; input: string }
  | { status: "known"; upc: string; releases: KnownRelease[] }
  | {
      status: "hint";
      upc: string;
      source: "cache" | "upcitemdb";
      product: ProductHint;
      guess: ReleaseGuess;
    }
  | { status: "unknown"; upc: string; reason: "not-found" | "rate-limited" | "error" };

export type BarcodeStore = {
  /** Releases whose saved UPC is any of these spellings. */
  findReleasesByUpc(variants: string[]): Promise<KnownRelease[]>;
  getCachedLookup(upc: string): Promise<CachedLookup | null>;
  saveLookup(upc: string, hint: ProductHint | null): Promise<void>;
  lines(): Promise<LineOption[]>;
};

/** A cached "not found" is retried after this long, in case the database has learned the code since. */
export const MISS_TTL_DAYS = 30;

function isFresh(fetchedAt: string, now: Date) {
  // SQLite CURRENT_TIMESTAMP is "YYYY-MM-DD HH:MM:SS" in UTC.
  const t = Date.parse(fetchedAt.includes("T") ? fetchedAt : fetchedAt.replace(" ", "T") + "Z");
  return Number.isFinite(t) && now.getTime() - t < MISS_TTL_DAYS * 86_400_000;
}

/**
 * Resolve a scanned code, cheapest source first:
 * 1. a release in the collection already saved with this UPC;
 * 2. the local cache of earlier remote lookups (hits forever, misses for MISS_TTL_DAYS);
 * 3. UPCitemdb, whose answer (hit or miss) is then cached;
 * 4. nothing, so the caller falls back to a manual form prefilled with the code.
 */
export async function resolveBarcode(
  input: string,
  store: BarcodeStore,
  remote: (upc: string) => Promise<ProductHint | null> = lookupUpcItemDb,
  now = new Date(),
): Promise<ScanResult> {
  const upc = normalizeUpc(input);
  if (!upc) return { status: "invalid", input };

  const known = await store.findReleasesByUpc(upcVariants(upc));
  if (known.length) return { status: "known", upc, releases: known };

  const withHint = async (source: "cache" | "upcitemdb", product: ProductHint): Promise<ScanResult> => ({
    status: "hint",
    upc,
    source,
    product,
    guess: guessFromProduct(product, await store.lines()),
  });
  const unknown = (reason: "not-found" | "rate-limited" | "error"): ScanResult => ({ status: "unknown", upc, reason });

  const cached = await store.getCachedLookup(upc);
  if (cached?.found && cached.title) return withHint("cache", { title: cached.title, brand: cached.brand });
  if (cached && !cached.found && isFresh(cached.fetchedAt, now)) return unknown("not-found");

  let product: ProductHint | null;
  try {
    product = await remote(upc);
  } catch (err) {
    if (err instanceof UpcRateLimitError) return unknown("rate-limited");
    console.error(`UPC lookup for ${upc} failed`, err);
    return unknown("error"); // not cached: an outage says nothing about the code
  }
  await store.saveLookup(upc, product);
  return product ? withHint("upcitemdb", product) : unknown("not-found");
}
