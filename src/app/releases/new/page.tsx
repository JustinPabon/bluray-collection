import Link from "next/link";
import { Suspense } from "react";
import { ReleaseForm, type ReleasePrefill } from "@/components/release-form";
import { getLabelsWithLines, getFilmWish, getTagSuggestions } from "@/lib/queries";
import { parseId } from "@/lib/ids";
import { isTmdbConfigured } from "@/lib/tmdb";
import { normalizeUpc } from "@/lib/upc";

type SearchParams = PageProps<"/releases/new">["searchParams"];

export default function NewReleasePage({ searchParams }: PageProps<"/releases/new">) {
  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Add a release</h1>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <NewRelease searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/**
 * The scan page links here with ?upc=&title=&year=&lineId=&format=&edition= to prefill the form;
 * the spine tracker links a missing spine with ?lineId=&spine=; the wishlist adds ?want=1 for an edition you want.
 */
function prefillFrom(sp: Awaited<SearchParams>): ReleasePrefill | undefined {
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const int = (k: string) => {
    const n = Number(one(k));
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };
  const upcRaw = one("upc");
  const prefill: ReleasePrefill = {
    upc: upcRaw ? (normalizeUpc(upcRaw) ?? undefined) : undefined,
    title: one("title")?.slice(0, 300),
    year: int("year") ?? null,
    lineId: int("lineId"),
    spineNumber: int("spine"),
    format: one("format"),
    editionType: one("edition"),
    want: one("want") === "1" || undefined,
  };
  return prefill.upc || prefill.title || prefill.lineId || prefill.want ? prefill : undefined;
}

async function NewRelease({ searchParams }: { searchParams: SearchParams }) {
  const [labels, knownTags, sp] = await Promise.all([getLabelsWithLines(), getTagSuggestions(), searchParams]);
  if (labels.every((l) => l.lines.length === 0)) {
    return (
      <p className="card p-6 text-sm">
        There are no labels yet. Run <code className="font-mono">npm run db:seed</code> or{" "}
        <Link href="/labels" className="text-accent underline">
          add a label and line
        </Link>{" "}
        first.
      </p>
    );
  }
  // The wishlist links here with ?wish= to add an edition of a wished-for film: one you got, or with &want=1 one you want.
  const wishId = typeof sp.wish === "string" ? parseId(sp.wish) : null;
  const filmWish = wishId ? await getFilmWish(wishId) : null;
  const prefill: ReleasePrefill | undefined =
    filmWish
      ? {
          title: filmWish.film.title,
          want: sp.want === "1" || undefined,
          wish: {
            id: filmWish.wish.id,
            film: {
              tmdbId: filmWish.film.tmdbId,
              title: filmWish.film.title,
              year: filmWish.film.year,
              originalTitle: filmWish.film.originalTitle,
              posterUrl: filmWish.film.posterUrl,
            },
            fields: {
              priority: String(filmWish.wish.priority),
              targetPrice: filmWish.wish.targetPrice?.toFixed(2) ?? "",
              notes: filmWish.wish.notes ?? "",
            },
          },
        }
      : prefillFrom(sp);
  return (
    <>
      {prefill?.upc && (
        <p className="card p-3 text-sm">
          From scan <span className="font-mono">{prefill.upc}</span>
          {prefill.title ? ". Check the guessed fields below before saving." : ". Fill in the rest below."}
        </p>
      )}
      {prefill?.wish && (
        <p className="card p-3 text-sm">
          {prefill.want ? "Adding the edition you want of " : "Adding the edition you got of "}
          <strong>{prefill.wish.film.title}</strong>.{" "}
          {prefill.want
            ? "It replaces the any-edition wish when you save."
            : "It comes off your wishlist when you save it with a copy."}
        </p>
      )}
      {!isTmdbConfigured() && (
        <p className="card p-3 text-sm text-muted">
          TMDB search is off because <code className="font-mono">TMDB_API_KEY</code> isn&apos;t set. You can still
          add films manually.
        </p>
      )}
      <ReleaseForm labels={labels} prefill={prefill} knownTags={knownTags} />
    </>
  );
}
