import Link from "next/link";
import type { ReleaseListItem } from "@/lib/queries";

export function ReleaseCard({ item }: { item: ReleaseListItem }) {
  const { release, films, labelName, lineName, hasSpineNumbers, copyCount, wishlisted } = item;
  const poster = films.find((f) => f.posterUrl)?.posterUrl;
  const directors = [...new Set(films.flatMap((f) => f.directors))];
  const year = films[0]?.year;

  return (
    <Link
      href={`/releases/${release.id}`}
      className={`card group flex flex-col overflow-hidden transition hover:border-foreground/40 ${copyCount === 0 ? "opacity-60" : ""}`}
    >
      <div className="relative aspect-[2/3] bg-border">
        {poster ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote TMDB poster
          <img src={poster} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <div className="flex size-full items-center justify-center p-3 text-center text-sm text-muted">
            {release.title}
          </div>
        )}
        {hasSpineNumbers && release.spineNumber != null && (
          <span className="absolute top-2 left-2 rounded bg-black/75 px-1.5 py-0.5 font-mono text-xs text-white">
            #{release.spineNumber}
          </span>
        )}
        <span className="absolute top-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs font-semibold text-white">
          {release.format}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <div className="text-sm leading-tight font-medium">{release.title}</div>
        <div className="text-xs text-muted">
          {[year, directors.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}
        </div>
        <div className="mt-auto pt-2 text-xs text-muted">
          {labelName === lineName ? lineName : `${labelName} · ${lineName}`}
        </div>
        <div className="flex flex-wrap gap-1">
          {release.editionType !== "standard" && <span className="chip">{release.editionType}</span>}
          {release.isOop && <span className="chip">OOP</span>}
          {copyCount === 0 && <span className="chip">{wishlisted ? "★ wishlist" : "not owned"}</span>}
          {copyCount > 1 && <span className="chip">{copyCount} copies</span>}
        </div>
      </div>
    </Link>
  );
}
