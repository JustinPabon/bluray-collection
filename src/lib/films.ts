const normalize = (title: string) => title.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Whether a film typed by hand and a TMDB film are the same one: same title, and years at most one apart (sources
 * often disagree by a year). Both years are needed, since a title alone can't tell a film from its remake.
 */
export function isSameFilm(
  a: { title: string; year: number | null },
  b: { title: string; year: number | null },
): boolean {
  if (a.year == null || b.year == null) return false;
  return normalize(a.title) === normalize(b.title) && Math.abs(a.year - b.year) <= 1;
}
