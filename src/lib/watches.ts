/** Ratings are stored as half-stars, 1–10, so the column stays an integer: 7 is 3½ stars. */
export const MAX_RATING = 10;

/** Every rating, best first, for a <select>. */
export const RATINGS = Array.from({ length: MAX_RATING }, (_, i) => MAX_RATING - i);

/** 7 → "★★★½", 1 → "½", 10 → "★★★★★". */
export function starsText(rating: number): string {
  return "★".repeat(Math.floor(rating / 2)) + (rating % 2 ? "½" : "");
}

export type WatchView = "log" | "unwatched";

export function parseWatchView(raw: string | string[] | undefined): WatchView {
  return (Array.isArray(raw) ? raw[0] : raw) === "unwatched" ? "unwatched" : "log";
}
