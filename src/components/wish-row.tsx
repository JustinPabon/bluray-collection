import Link from "next/link";
import type { WishItem } from "@/lib/queries";
import { formatMoney } from "@/lib/stats";
import { priorityText } from "@/lib/wishlist";
import { PosterThumb } from "./poster";
import { WishActions } from "./wishlist-forms";

/** One wishlist entry with its actions, on the Wishlist page and the release page. */
export function WishRow({ wish, knownTags }: { wish: WishItem; knownTags: string[] }) {
  return (
    <li className="card flex flex-wrap items-start gap-3 p-3 text-sm">
      <PosterThumb url={wish.posterUrl} />
      <div className="min-w-0 grow basis-48 space-y-1">
        <div>
          {wish.releaseId ? (
            <Link href={`/releases/${wish.releaseId}`} className="font-medium hover:underline">
              {wish.title}
            </Link>
          ) : (
            <span className="font-medium">{wish.title}</span>
          )}
          {wish.year && <span className="text-muted"> ({wish.year})</span>}
        </div>
        <div className="text-muted">{wish.detail}</div>
        <div className="flex flex-wrap gap-1">
          <span className="chip">{priorityText(wish.priority)}</span>
          {wish.targetPrice != null && <span className="chip">target {formatMoney(wish.targetPrice)}</span>}
          {wish.isOop && <span className="chip">out of print</span>}
          {/* A copy added some other way (a scan, the release page) doesn't remove the wish, so point it out. */}
          {wish.owned && <span className="chip border-wish text-wish">you own a copy</span>}
        </div>
        {wish.notes && <p className="whitespace-pre-line text-muted">{wish.notes}</p>}
      </div>
      <WishActions wish={wish} knownTags={knownTags} />
    </li>
  );
}
