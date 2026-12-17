import Link from "next/link";
import { Suspense } from "react";
import { ReleaseCard } from "@/components/release-card";
import { EDITION_TYPES, FORMATS } from "@/db/schema";
import { parseFilters, type CollectionFilters } from "@/lib/filters";
import { getAllTags, getLabelsWithLines, listReleases } from "@/lib/queries";

export default function CollectionPage(props: PageProps<"/">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Collection</h1>
      <Suspense fallback={<p className="text-sm text-muted">Loading collection…</p>}>
        <Collection searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Collection({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const filters = parseFilters(await searchParams);
  const [items, labelGroups, tags] = await Promise.all([
    listReleases(filters),
    getLabelsWithLines(),
    getAllTags(),
  ]);
  const anyFilter = Object.values(filters).some((v) => v !== undefined);
  const owned = items.filter((i) => i.copyCount > 0).length;

  return (
    <>
      <FilterBar filters={filters} labels={labelGroups.map((g) => g.label)} tags={tags.map((t) => t.name)} />

      <p className="text-sm text-muted">
        {items.length} release{items.length === 1 ? "" : "s"}
        {owned !== items.length && ` · ${owned} owned`}
        {anyFilter && (
          <>
            {" · "}
            <Link href="/" className="underline">
              clear filters
            </Link>
          </>
        )}
      </p>

      {items.length === 0 ? (
        <div className="card p-8 text-center text-sm text-muted">
          {anyFilter ? (
            "Nothing matches these filters."
          ) : (
            <>
              Your shelf is empty.{" "}
              <Link href="/releases/new" className="text-accent underline">
                Add your first release
              </Link>
              .
            </>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((item) => (
            <li key={item.release.id} className="flex">
              <ReleaseCard item={item} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Plain GET form: filters live in the URL, so they're shareable and work without JS. */
function FilterBar({
  filters,
  labels,
  tags,
}: {
  filters: CollectionFilters;
  labels: { id: number; name: string }[];
  tags: string[];
}) {
  return (
    <form method="get" className="card grid gap-3 p-3 sm:grid-cols-3 lg:grid-cols-7">
      <input
        type="search"
        name="q"
        defaultValue={filters.q}
        placeholder="Title, director or UPC…"
        aria-label="Search"
        className="input sm:col-span-3 lg:col-span-2"
      />
      <select name="label" defaultValue={filters.labelId ?? ""} aria-label="Label" className="input">
        <option value="">All labels</option>
        {labels.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
      <select name="format" defaultValue={filters.format ?? ""} aria-label="Format" className="input">
        <option value="">All formats</option>
        {FORMATS.map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
      <select name="edition" defaultValue={filters.edition ?? ""} aria-label="Edition" className="input">
        <option value="">All editions</option>
        {EDITION_TYPES.map((e) => (
          <option key={e}>{e}</option>
        ))}
      </select>
      <select name="tag" defaultValue={filters.tag ?? ""} aria-label="Tag" className="input">
        <option value="">All tags</option>
        {tags.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <div className="flex gap-2">
        <select name="owned" defaultValue={filters.owned ?? ""} aria-label="Ownership" className="input">
          <option value="">Owned + not</option>
          <option value="owned">Owned</option>
          <option value="unowned">Not owned</option>
        </select>
        <button type="submit" className="btn">
          Filter
        </button>
      </div>
    </form>
  );
}
