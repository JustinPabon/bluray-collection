"use client";

import { useEffect, useRef, useState } from "react";
import type { FilmCandidate } from "@/lib/tmdb";
import type { FilmInput } from "@/lib/validation";

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; results: FilmCandidate[] }
  | { status: "error"; message: string };

/** Pick one or more films for a release. Serializes the selection into a hidden `films` input. */
export function FilmPicker({
  initial,
  error,
  suggestion,
}: {
  initial: FilmInput[];
  error?: string;
  /** A title (and year) guessed from a scanned barcode: starts the search and fills the manual fields. */
  suggestion?: { title: string; year: number | null };
}) {
  const [selected, setSelected] = useState<FilmInput[]>(initial);
  const [query, setQuery] = useState(initial.length ? "" : (suggestion?.title ?? ""));
  const [search, setSearch] = useState<SearchState>({ status: "idle" });
  const [manualTitle, setManualTitle] = useState(suggestion?.title ?? "");
  const [manualYear, setManualYear] = useState(suggestion?.year ? String(suggestion.year) : "");
  const requestId = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const id = ++requestId.current;
    const timer = setTimeout(async () => {
      setSearch({ status: "loading" });
      try {
        const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(q)}`);
        const body = await res.json();
        if (id !== requestId.current) return; // a newer search started
        if (!res.ok) setSearch({ status: "error", message: body.error ?? "Search failed" });
        else setSearch({ status: "done", results: body.results });
      } catch {
        if (id === requestId.current) setSearch({ status: "error", message: "Search failed" });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  function add(film: FilmInput) {
    setSelected((s) =>
      s.some((f) => (film.tmdbId ? f.tmdbId === film.tmdbId : !f.tmdbId && f.title === film.title && f.year === film.year))
        ? s
        : [...s, film],
    );
  }

  function addManual() {
    const title = manualTitle.trim();
    if (!title) return;
    const year = Number(manualYear);
    add({ tmdbId: null, title, year: Number.isInteger(year) && year > 1800 ? year : null });
    setManualTitle("");
    setManualYear("");
  }

  return (
    <div className="space-y-3">
      <input type="hidden" name="films" value={JSON.stringify(selected)} />

      {selected.length > 0 && (
        <ul className="space-y-2">
          {selected.map((f, i) => (
            <li key={`${f.tmdbId ?? f.title}-${i}`} className="card flex items-center gap-3 p-2">
              <Poster url={f.posterUrl} />
              <div className="flex-1 text-sm">
                <div className="font-medium">
                  {f.title} {f.year && <span className="text-muted">({f.year})</span>}
                </div>
                <div className="text-xs text-muted">{f.tmdbId ? `TMDB #${f.tmdbId}` : "Added manually"}</div>
              </div>
              <button
                type="button"
                className="btn text-xs"
                onClick={() => setSelected((s) => s.filter((_, j) => j !== i))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <div>
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (e.target.value.trim().length < 2) setSearch({ status: "idle" });
          }}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          placeholder="Search TMDB for a film…"
          aria-label="Search TMDB for a film"
          className="input"
        />
        {search.status === "loading" && <p className="mt-2 text-xs text-muted">Searching…</p>}
        {search.status === "error" && <p className="mt-2 text-xs text-danger">{search.message}</p>}
        {search.status === "done" && (
          <ul className="mt-2 max-h-72 overflow-y-auto rounded-md border border-border">
            {search.results.length === 0 && <li className="p-3 text-sm text-muted">No matches.</li>}
            {search.results.map((r) => (
              <li key={r.tmdbId}>
                <button
                  type="button"
                  onClick={() => {
                    add(r);
                    setQuery("");
                    setSearch({ status: "idle" });
                  }}
                  className="flex w-full items-center gap-3 p-2 text-left text-sm hover:bg-background"
                >
                  <Poster url={r.posterUrl} />
                  <span>
                    {r.title} {r.year && <span className="text-muted">({r.year})</span>}
                    {r.originalTitle && <span className="block text-xs text-muted">{r.originalTitle}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-muted">Not on TMDB? Add a film manually</summary>
        <div className="mt-2 flex gap-2">
          <input
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addManual();
              }
            }}
            placeholder="Title"
            aria-label="Film title"
            className="input"
          />
          <input
            value={manualYear}
            onChange={(e) => setManualYear(e.target.value)}
            placeholder="Year"
            aria-label="Film year"
            inputMode="numeric"
            className="input w-24"
          />
          <button type="button" className="btn" onClick={addManual}>
            Add
          </button>
        </div>
      </details>

      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

function Poster({ url }: { url?: string | null }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- remote TMDB thumbnails; no need for next/image here
    <img src={url} alt="" className="h-12 w-8 rounded object-cover" />
  ) : (
    <div className="h-12 w-8 rounded bg-border" />
  );
}
