import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { listReleases, type ReleaseListItem } from "@/lib/queries";
import { arrangeShelf, parseShelfSort, primaryDirector, releaseYear, SHELF_SORTS, type ShelfSort } from "@/lib/shelf";

export const metadata: Metadata = { title: "Shelf view · Shelf" };

const SORT_TEXT: Record<ShelfSort, string> = { label: "Label & spine", director: "Director", year: "Year" };

export default function ShelfPage(props: PageProps<"/shelf">) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Shelf view</h1>
        <p className="text-sm text-muted">What you own, arranged the way it sits (or could sit) on the shelf.</p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted">Loading shelf…</p>}>
        <ShelfView searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function ShelfView({ searchParams }: Pick<PageProps<"/shelf">, "searchParams">) {
  const sort = parseShelfSort((await searchParams).sort);
  const items = await listReleases({ owned: "owned" });
  const groups = arrangeShelf(items, sort);

  return (
    <>
      <nav aria-label="Sort shelf" className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Arrange by</span>
        {SHELF_SORTS.map((s) => (
          <Link
            key={s}
            href={s === "label" ? "/shelf" : `/shelf?sort=${s}`}
            aria-current={s === sort ? "page" : undefined}
            className={`btn ${s === sort ? "btn-primary" : ""}`}
          >
            {SORT_TEXT[s]}
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <div className="card p-8 text-center text-sm text-muted">
          Nothing on the shelf yet: only releases with an owned copy appear here.{" "}
          <Link href="/releases/new" className="text-accent underline">
            Add one
          </Link>
          .
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g.heading} className="space-y-3">
              <h2 className="flex items-baseline gap-2 border-b border-border pb-1 font-semibold">
                {g.heading}
                <span className="text-sm font-normal text-muted">{g.items.length}</span>
              </h2>
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
                {g.items.map((item) => (
                  <li key={item.release.id}>
                    <Cover item={item} sort={sort} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

/** A compact cover with the detail that matters for the current arrangement. */
function Cover({ item, sort }: { item: ReleaseListItem; sort: ShelfSort }) {
  const { release, films, hasSpineNumbers, labelName, copyCount } = item;
  const poster = films.find((f) => f.posterUrl)?.posterUrl;
  const year = releaseYear(item);
  const spine = hasSpineNumbers && release.spineNumber != null ? `#${release.spineNumber}` : null;
  const caption = sort === "label" ? spine : [year, sort === "director" ? null : primaryDirector(item)].filter(Boolean).join(" · ");
  const sub = sort === "label" ? null : labelName;

  return (
    <Link href={`/releases/${release.id}`} className="group block space-y-1" title={release.title}>
      <div className="relative aspect-[2/3] overflow-hidden rounded-md border border-border bg-border transition group-hover:border-foreground/40">
        {poster ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote TMDB poster
          <img src={poster} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <div className="flex size-full items-center justify-center p-2 text-center text-xs text-muted">
            {release.title}
          </div>
        )}
        {release.format.startsWith("4K") && (
          <span className="absolute top-1 right-1 rounded bg-black/75 px-1 text-[10px] font-semibold text-white">4K</span>
        )}
        {copyCount > 1 && (
          <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[10px] text-white">×{copyCount}</span>
        )}
      </div>
      <div className="truncate text-xs font-medium">{release.title}</div>
      {(caption || sub) && (
        <div className="truncate text-[11px] text-muted">
          {[caption, sub].filter(Boolean).join(" · ")}
        </div>
      )}
    </Link>
  );
}
