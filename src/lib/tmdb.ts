/**
 * Minimal TMDB client: search movies and fetch details (with directors).
 * Set TMDB_API_KEY in .env.local. Either credential style works:
 * the v4 "API Read Access Token" (a long token starting with "ey") or the v3 "API Key".
 */

const API = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p/w342";

export type FilmCandidate = {
  tmdbId: number | null;
  title: string;
  originalTitle: string | null;
  year: number | null;
  posterUrl: string | null;
};

export type FilmDetails = FilmCandidate & {
  directors: string[];
  runtime: number | null;
};

export class TmdbNotConfiguredError extends Error {
  constructor() {
    super("TMDB_API_KEY is not set");
  }
}

export function isTmdbConfigured() {
  return Boolean(process.env.TMDB_API_KEY);
}

function yearOf(date: unknown): number | null {
  if (typeof date !== "string" || date.length < 4) return null;
  const y = Number(date.slice(0, 4));
  return Number.isFinite(y) ? y : null;
}

function posterOf(path: unknown): string | null {
  return typeof path === "string" && path ? `${IMAGE_BASE}${path}` : null;
}

type RawMovie = {
  id: number;
  title?: string;
  original_title?: string;
  release_date?: string;
  poster_path?: string | null;
};

export function parseSearchResults(json: unknown): FilmCandidate[] {
  const results = (json as { results?: RawMovie[] })?.results;
  if (!Array.isArray(results)) return [];
  return results
    .filter((m) => typeof m?.id === "number" && m.title)
    .map((m) => ({
      tmdbId: m.id,
      title: m.title!,
      originalTitle:
        m.original_title && m.original_title !== m.title
          ? m.original_title
          : null,
      year: yearOf(m.release_date),
      posterUrl: posterOf(m.poster_path),
    }));
}

export function parseMovieDetails(json: unknown): FilmDetails {
  const m = json as RawMovie & {
    runtime?: number | null;
    credits?: { crew?: { job?: string; name?: string }[] };
  };
  if (typeof m?.id !== "number" || !m.title) {
    throw new Error("Unexpected TMDB movie payload");
  }
  const directors = (m.credits?.crew ?? [])
    .filter((c) => c.job === "Director" && c.name)
    .map((c) => c.name!);
  return {
    tmdbId: m.id,
    title: m.title,
    originalTitle:
      m.original_title && m.original_title !== m.title
        ? m.original_title
        : null,
    year: yearOf(m.release_date),
    posterUrl: posterOf(m.poster_path),
    directors: [...new Set(directors)],
    runtime: typeof m.runtime === "number" && m.runtime > 0 ? m.runtime : null,
  };
}

async function tmdbFetch(path: string, params: Record<string, string>) {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new TmdbNotConfiguredError();

  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const headers: HeadersInit = { accept: "application/json" };
  if (key.startsWith("ey")) headers.authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);

  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`TMDB ${path} failed: ${res.status}`);
  return res.json();
}

export async function searchMovies(query: string): Promise<FilmCandidate[]> {
  const q = query.trim();
  if (!q) return [];
  return parseSearchResults(
    await tmdbFetch("/search/movie", { query: q, include_adult: "false" }),
  );
}

export async function getMovieDetails(tmdbId: number): Promise<FilmDetails> {
  return parseMovieDetails(
    await tmdbFetch(`/movie/${tmdbId}`, { append_to_response: "credits" }),
  );
}
