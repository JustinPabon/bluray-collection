import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { deleteCopy, deleteFeature, deleteRelease } from "@/app/actions";
import { ConfirmButton } from "@/components/form";
import { AddCopyForm, AddFeatureForm, EditCopyForm } from "@/components/release-subforms";
import { LogWatch } from "@/components/watch-forms";
import { WatchList } from "@/components/watch-list";
import { WishForReleaseForm } from "@/components/wishlist-forms";
import { WishRow } from "@/components/wish-row";
import { parseId } from "@/lib/ids";
import {
  getRelease,
  getTagSuggestions,
  getWatchableFilms,
  getWatches,
  getWishlist,
  type ReleaseDetail,
  type WatchableFilm,
  type WatchItem,
  type WishItem,
} from "@/lib/queries";

export default function ReleasePage(props: PageProps<"/releases/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading release…</p>}>
      <Release params={props.params} />
    </Suspense>
  );
}

async function Release({ params }: Pick<PageProps<"/releases/[id]">, "params">) {
  const id = parseId((await params).id);
  if (!id) notFound();
  const [detail, knownTags, wishes, watches, watchable] = await Promise.all([
    getRelease(id),
    getTagSuggestions(),
    getWishlist(id),
    getWatches(id),
    getWatchableFilms(id),
  ]);
  if (!detail) notFound();

  const { release, line, label, films } = detail;
  const poster = films.find((f) => f.posterUrl)?.posterUrl;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-6 sm:flex-row">
        <div className="w-40 shrink-0">
          {poster ? (
            // eslint-disable-next-line @next/next/no-img-element -- remote TMDB poster
            <img src={poster} alt="" className="w-full rounded-lg border border-border" />
          ) : (
            <div className="aspect-[2/3] w-full rounded-lg bg-border" />
          )}
        </div>
        <div className="flex-1 space-y-3">
          <div className="text-sm text-muted">
            {label.name}
            {line.name !== label.name && ` · ${line.name}`}
            {line.hasSpineNumbers && release.spineNumber != null && (
              <span className="ml-2 font-mono">#{release.spineNumber}</span>
            )}
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">{release.title}</h1>
          <div className="flex flex-wrap gap-1">
            <span className="chip">{release.format}</span>
            {release.region && <span className="chip">{release.region === "free" ? "Region free" : `Region ${release.region}`}</span>}
            <span className="chip">
              {release.editionType}
              {release.limitedQty ? ` · ${release.limitedQty.toLocaleString()} units` : ""}
            </span>
            {release.isOop && <span className="chip">out of print</span>}
          </div>
          <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-1 text-sm">
            {release.releaseDate && (
              <>
                <dt className="text-muted">Released</dt>
                <dd>{release.releaseDate}</dd>
              </>
            )}
            {release.upc && (
              <>
                <dt className="text-muted">UPC</dt>
                <dd className="font-mono">{release.upc}</dd>
              </>
            )}
            {release.transferNotes && (
              <>
                <dt className="text-muted">Transfer</dt>
                <dd>{release.transferNotes}</dd>
              </>
            )}
          </dl>
          <div className="flex gap-2 pt-2">
            <Link href={`/releases/${release.id}/edit`} className="btn">
              Edit
            </Link>
            <ConfirmButton
              action={deleteRelease.bind(null, release.id)}
              confirmText={`Delete "${release.title}" and all its copies? This can't be undone.`}
            >
              Delete release
            </ConfirmButton>
          </div>
        </div>
      </div>

      <FilmsSection films={films} />
      <CopiesSection detail={detail} knownTags={knownTags} />
      <WishlistSection releaseId={release.id} wishes={wishes} knownTags={knownTags} />
      <WatchesSection releaseId={release.id} watches={watches} films={watchable} />
      <FeaturesSection detail={detail} />
    </div>
  );
}

function FilmsSection({ films }: { films: ReleaseDetail["films"] }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{films.length === 1 ? "Film" : `Films (${films.length})`}</h2>
      <ul className="card divide-y divide-border">
        {films.map((f) => (
          <li key={f.id} className="flex items-baseline justify-between gap-4 p-3 text-sm">
            <div>
              <span className="font-medium">{f.title}</span>
              {f.year && <span className="text-muted"> ({f.year})</span>}
              {f.originalTitle && <span className="block text-xs text-muted">{f.originalTitle}</span>}
            </div>
            <div className="text-right text-xs text-muted">
              {f.directors.join(", ")}
              {f.runtime && ` · ${f.runtime} min`}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CopiesSection({ detail, knownTags }: { detail: ReleaseDetail; knownTags: string[] }) {
  const { copies, release } = detail;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">My copies ({copies.length})</h2>
      {copies.length > 0 && (
        <ul className="space-y-2">
          {copies.map((c) => (
            <li key={c.id} className="card flex flex-wrap items-start gap-2 p-3 text-sm">
              <div className="basis-full space-y-1 sm:basis-0 sm:flex-1">
                <div>
                  {[
                    c.acquiredOn && `Acquired ${c.acquiredOn}`,
                    c.pricePaid != null && `$${c.pricePaid.toFixed(2)}`,
                    c.store,
                  ]
                    .filter(Boolean)
                    .join(" · ") || <span className="text-muted">No purchase details</span>}
                </div>
                <div className="flex flex-wrap gap-1">
                  {c.condition && <span className="chip">{c.condition}</span>}
                  {c.hasSlipcover && <span className="chip">slipcover</span>}
                  {c.isSealed && <span className="chip">sealed</span>}
                  {c.location && <span className="chip">📍 {c.location}</span>}
                  {c.tags.map((t) => (
                    <Link key={t} href={`/?tag=${encodeURIComponent(t)}`} className="chip hover:text-foreground">
                      #{t}
                    </Link>
                  ))}
                </div>
                {c.notes && <p className="text-muted">{c.notes}</p>}
              </div>
              <EditCopyForm copy={c} releaseId={release.id} knownTags={knownTags} />
              <ConfirmButton action={deleteCopy.bind(null, c.id, release.id)} confirmText="Remove this copy?">
                Remove
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      <details className="card p-3" open={copies.length === 0}>
        <summary className="cursor-pointer text-sm font-medium">Add a copy</summary>
        {/* Linked from the scan page; browsers open a closed <details> to reveal a fragment target inside it. */}
        <div id="add-copy" className="scroll-mt-4 pt-4">
          <AddCopyForm releaseId={release.id} knownTags={knownTags} />
        </div>
      </details>
    </section>
  );
}

function WishlistSection({ releaseId, wishes, knownTags }: { releaseId: number; wishes: WishItem[]; knownTags: string[] }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Wishlist</h2>
      {wishes.length > 0 && (
        <ul className="space-y-2">
          {wishes.map((w) => (
            <WishRow key={w.id} wish={w} knownTags={knownTags} />
          ))}
        </ul>
      )}
      {!wishes.some((w) => w.releaseId === releaseId) && (
        <details className="card p-3">
          <summary className="cursor-pointer text-sm font-medium">Wish for this edition</summary>
          <div className="pt-4">
            <WishForReleaseForm releaseId={releaseId} />
          </div>
        </details>
      )}
    </section>
  );
}

function WatchesSection({ releaseId, watches, films }: { releaseId: number; watches: WatchItem[]; films: WatchableFilm[] }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Watches ({watches.length})</h2>
      {watches.length > 0 && <WatchList watches={watches} films={films} />}
      <LogWatch films={films} releaseId={releaseId} />
    </section>
  );
}

function FeaturesSection({ detail }: { detail: ReleaseDetail }) {
  const { features, release } = detail;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Special features ({features.length})</h2>
      {features.length > 0 && (
        <ul className="card divide-y divide-border">
          {features.map((f) => (
            <li key={f.id} className="flex items-center gap-3 p-3 text-sm">
              <span className="chip">{f.kind}</span>
              <span className="flex-1">
                {f.description}
                {f.contributor && <span className="text-muted"> ({f.contributor})</span>}
              </span>
              <ConfirmButton action={deleteFeature.bind(null, f.id, release.id)} confirmText="Remove this feature?">
                Remove
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      <AddFeatureForm releaseId={release.id} />
    </section>
  );
}
