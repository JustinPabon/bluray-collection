import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getSpineLines } from "@/lib/queries";
import { buildSpineGrid, compressRanges, SPINE_GRID_LIMIT, type SpineCell, type SpineStatus } from "@/lib/spines";

export const metadata: Metadata = { title: "Spines · Shelf" };

export default function SpinesPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Spine tracker</h1>
        <p className="max-w-2xl text-sm text-muted">
          Every spine-numbered line, from #1 to the highest spine you&apos;ve entered. Toggle which lines are numbered
          on the{" "}
          <Link href="/labels" className="underline">
            Labels
          </Link>{" "}
          page.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted">Loading spines…</p>}>
        <Spines />
      </Suspense>
    </div>
  );
}

const STATUS_TEXT: Record<SpineStatus, string> = {
  owned: "owned",
  wishlisted: "wishlisted",
  unowned: "in catalog, not owned",
  missing: "not entered yet",
};

/** Fill, outline style and a ★ keep the four states distinct without relying on color alone. */
const CELL_CLASS: Record<SpineStatus, string> = {
  owned: "border border-accent bg-accent font-semibold text-accent-foreground hover:opacity-85",
  wishlisted: "border-2 border-wish text-wish hover:bg-wish/10",
  unowned: "border border-foreground/40 hover:border-foreground",
  missing: "border border-dashed border-border text-muted/70 hover:border-muted hover:text-foreground",
};

async function Spines() {
  const lineData = await getSpineLines();
  const withReleases = lineData.filter((l) => l.releases.length > 0);
  const empty = lineData.filter((l) => l.releases.length === 0);

  if (lineData.length === 0) {
    return (
      <p className="card p-6 text-sm text-muted">
        No lines are marked as spine-numbered.{" "}
        <Link href="/labels" className="text-accent underline">
          Mark one on the Labels page
        </Link>
        .
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <Legend />

      {withReleases.length === 0 && (
        <p className="card p-6 text-sm text-muted">
          No releases with spine numbers yet. Give a release in a numbered line a spine # and it shows up here.
        </p>
      )}

      {withReleases.map(({ line, labelName, releases }) => {
        const grid = buildSpineGrid(releases);
        const highest = grid.cells.length;
        const pct = highest ? Math.round((grid.ownedCount / highest) * 100) : 0;
        return (
          <section key={line.id} id={`line-${line.id}`} className="card scroll-mt-4 space-y-3 p-4">
            <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="font-semibold">
                {line.name}
                {labelName !== line.name && <span className="ml-2 text-sm font-normal text-muted">{labelName}</span>}
              </h2>
              <span className="text-sm text-muted">
                {grid.ownedCount} of {highest} owned · {pct}%
              </span>
            </header>

            {highest > 0 && (
              <ol className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1" aria-label={`${line.name} spines`}>
                {grid.cells.map((cell) => (
                  <li key={cell.spine}>
                    <Cell cell={cell} lineId={line.id} />
                  </li>
                ))}
              </ol>
            )}

            {grid.gaps.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted hover:text-foreground">
                  {grid.gaps.length} gap{grid.gaps.length === 1 ? "" : "s"} up to #{highest}
                </summary>
                <p className="mt-2 font-mono text-xs leading-relaxed">{compressRanges(grid.gaps)}</p>
              </details>
            )}

            {grid.overflow.length > 0 && (
              <p className="text-xs text-danger">
                Not drawn (spine above {SPINE_GRID_LIMIT}, probably a typo):{" "}
                {grid.overflow.map((r, i) => (
                  <span key={r.id}>
                    {i > 0 && ", "}
                    <Link href={`/releases/${r.id}`} className="underline">
                      #{r.spine} {r.title}
                    </Link>
                  </span>
                ))}
              </p>
            )}
          </section>
        );
      })}

      {empty.length > 0 && (
        <p className="text-sm text-muted">
          No numbered releases yet in: {empty.map((l) => l.line.name).join(", ")}.
        </p>
      )}
    </div>
  );
}

function Cell({ cell, lineId }: { cell: SpineCell; lineId: number }) {
  const first = cell.releases[0];
  const titles = cell.releases.map((r) => r.title).join(" / ");
  const label = `#${cell.spine}${titles ? ` ${titles}` : ""}: ${STATUS_TEXT[cell.status]}`;
  // A missing spine links to the add form, pre-set to this line and number.
  const href = first ? `/releases/${first.id}` : `/releases/new?lineId=${lineId}&spine=${cell.spine}`;
  return (
    <Link
      href={href}
      title={label}
      aria-label={label}
      data-status={cell.status}
      className={`flex h-9 items-center justify-center rounded font-mono text-xs transition ${CELL_CLASS[cell.status]}`}
    >
      {cell.status === "wishlisted" && <span aria-hidden>★</span>}
      {cell.spine}
    </Link>
  );
}

function Legend() {
  const items: SpineStatus[] = ["owned", "wishlisted", "unowned", "missing"];
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted" aria-label="Legend">
      {items.map((s) => (
        <li key={s} className="flex items-center gap-2">
          <span className={`flex h-6 w-8 items-center justify-center rounded font-mono text-[10px] ${CELL_CLASS[s]}`} aria-hidden>
            {s === "wishlisted" ? "★" : "12"}
          </span>
          {STATUS_TEXT[s]}
        </li>
      ))}
    </ul>
  );
}
