import Link from "next/link";
import type { WatchableFilm, WatchItem } from "@/lib/queries";
import { starsText } from "@/lib/watches";
import { PosterThumb } from "./poster";
import { WatchActions } from "./watch-forms";

/** Logged watches as rows. `films` supplies the copies each entry's edit form offers. */
export function WatchList({ watches, films }: { watches: WatchItem[]; films: WatchableFilm[] }) {
  const filmById = new Map(films.map((f) => [f.id, f]));
  return (
    <ul className="space-y-2" aria-label="Watches">
      {watches.map((w) => (
        <li key={w.id} className="card flex flex-wrap items-start gap-3 p-3 text-sm">
          <PosterThumb url={w.posterUrl} />
          <div className="min-w-0 grow basis-48 space-y-1">
            <div>
              <span className="font-medium">{w.filmTitle}</span>
              {w.filmYear && <span className="text-muted"> ({w.filmYear})</span>}
              {w.rating != null && (
                <span role="img" className="ml-2 whitespace-nowrap text-wish" aria-label={`Rated ${w.rating / 2} out of 5`}>
                  {starsText(w.rating)}
                </span>
              )}
            </div>
            <div className="text-muted">
              {w.watchedOn}
              {w.release && (
                <>
                  {" · from "}
                  <Link href={`/releases/${w.release.id}`} className="underline hover:text-foreground">
                    {w.release.title}
                  </Link>
                </>
              )}
            </div>
            {w.notes && <p className="whitespace-pre-line text-muted">{w.notes}</p>}
          </div>
          <WatchActions
            watch={w}
            film={filmById.get(w.filmId) ?? { id: w.filmId, title: w.filmTitle, year: w.filmYear, copies: [] }}
          />
        </li>
      ))}
    </ul>
  );
}
