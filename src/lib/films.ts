const normalize = (title: string) => title.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Whether a manually added film and a TMDB film are the same one: same title, and years at most one apart (sources
 * often disagree by a year). Both years are needed, since a title alone can't tell a film from its remake.
 */
export function isSameFilm(
  manual: { title: string; year: number | null },
  tmdb: { title: string; year: number | null },
): boolean {
  if (manual.year == null || tmdb.year == null) return false;
  return normalize(manual.title) === normalize(tmdb.title) && Math.abs(manual.year - tmdb.year) <= 1;
}
