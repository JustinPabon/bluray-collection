import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PosterThumb } from "@/components/poster";
import { LogWatch } from "@/components/watch-forms";
import { WatchList } from "@/components/watch-list";
import { getUnwatchedFilms, getWatchableFilms, getWatches } from "@/lib/queries";
import { parseWatchView, type WatchView } from "@/lib/watches";

export const metadata: Metadata = { title: "Watch log · Shelf" };

export default function WatchesPage(props: PageProps<"/watches">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Watch log</h1>
      <Suspense fallback={<p className="text-sm text-muted">Loading watches…</p>}>
        <Watches searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const VIEWS: { view: WatchView; href: string; text: string }[] = [
  { view: "log", href: "/watches", text: "Watched" },
  { view: "unwatched", href: "/watches?view=unwatched", text: "Owned, never watched" },
];

async function Watches({ searchParams }: Pick<PageProps<"/watches">, "searchParams">) {
  const view = parseWatchView((await searchParams).view);
  return (
    <>
      <nav aria-label="Watch log view" className="flex flex-wrap gap-2 text-sm">
        {VIEWS.map((v) => (
          <Link
            key={v.view}
            href={v.href}
            aria-current={v.view === view ? "page" : undefined}
            className={`btn ${v.view === view ? "btn-primary" : ""}`}
          >
            {v.text}
          </Link>
        ))}
      </nav>
      {view === "log" ? <Log /> : <Unwatched />}
    </>
  );
}

async function Log() {
  const [watches, films] = await Promise.all([getWatches(), getWatchableFilms()]);
  if (films.length === 0) {
    return (
      <p className="card p-8 text-center text-sm text-muted">
        Nothing to log yet.{" "}
        <Link href="/releases/new" className="text-accent underline">
          Add a release
        </Link>{" "}
        and its films can be logged here.
      </p>
    );
  }
  const distinct = new Set(watches.map((w) => w.filmId)).size;
  return (
    <div className="space-y-3">
      <LogWatch films={films} />
      <p className="text-sm text-muted">
        {watches.length === 0
          ? "No watches logged yet."
          : `${watches.length} watch${watches.length === 1 ? "" : "es"} of ${distinct} film${distinct === 1 ? "" : "s"}`}
      </p>
      {watches.length > 0 && <WatchList watches={watches} films={films} />}
    </div>
  );
}

async function Unwatched() {
  const [{ ownedFilms, films }, watchable] = await Promise.all([getUnwatchedFilms(), getWatchableFilms()]);
  if (films.length === 0) {
    return (
      <p className="card p-8 text-center text-sm text-muted">
        {ownedFilms === 0 ? "You don't own any films yet." : "You've watched every film you own."}
      </p>
    );
  }
  const watchableById = new Map(watchable.map((f) => [f.id, f]));
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {films.length} of {ownedFilms} owned film{ownedFilms === 1 ? "" : "s"} never logged as watched
      </p>
      <ul className="space-y-2" aria-label="Never watched">
        {films.map(({ film, editions }) => (
          <li key={film.id} className="card flex flex-wrap items-start gap-3 p-3 text-sm">
            <PosterThumb url={film.posterUrl} />
            <div className="min-w-0 grow basis-48 space-y-1">
              <div>
                <span className="font-medium">{film.title}</span>
                {film.year && <span className="text-muted"> ({film.year})</span>}
              </div>
              <div className="text-xs text-muted">
                {[film.directors.join(", "), film.runtime && `${film.runtime} min`].filter(Boolean).join(" · ")}
              </div>
              {editions.map((e) => (
                <Link key={e.id} href={`/releases/${e.id}`} className="block text-muted underline hover:text-foreground">
                  {e.title === film.title ? e.text : `${e.title}, ${e.text}`}
                </Link>
              ))}
            </div>
            <LogWatch films={[watchableById.get(film.id) ?? { ...film, copies: [] }]} />
          </li>
        ))}
      </ul>
    </div>
  );
}
