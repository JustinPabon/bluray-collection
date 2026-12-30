import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { WishForFilmsForm } from "@/components/wishlist-forms";
import { WishRow } from "@/components/wish-row";
import { getTagSuggestions, getWishlist } from "@/lib/queries";
import { formatMoney } from "@/lib/stats";

export const metadata: Metadata = { title: "Wishlist · Shelf" };

export default function WishlistPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Wishlist</h1>
        <p className="max-w-2xl text-sm text-muted">
          What you&apos;re hunting for, most wanted first.
        </p>
      </div>
      <Link href="/releases/new?want=1" className="btn">
        Wish for a specific edition
      </Link>
      <details className="card p-3">
        <summary className="cursor-pointer text-sm font-medium">Wish for a film, any edition</summary>
        <div className="pt-4">
          <WishForFilmsForm />
        </div>
      </details>
      <Suspense fallback={<p className="text-sm text-muted">Loading wishlist…</p>}>
        <Wishes />
      </Suspense>
    </div>
  );
}

async function Wishes() {
  const [wishes, knownTags] = await Promise.all([getWishlist(), getTagSuggestions()]);
  if (wishes.length === 0) {
    return <p className="card p-8 text-center text-sm text-muted">Your wishlist is empty.</p>;
  }
  const priced = wishes.filter((w) => w.targetPrice != null);
  const total = priced.reduce((sum, w) => sum + (w.targetPrice ?? 0), 0);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {wishes.length} wish{wishes.length === 1 ? "" : "es"}
        {priced.length > 0 && ` · ${formatMoney(total)} at target prices`}
        {priced.length > 0 && priced.length < wishes.length && ` (${wishes.length - priced.length} without one)`}
      </p>
      <ul className="space-y-2" aria-label="Wishlist">
        {wishes.map((w) => (
          <WishRow key={w.id} wish={w} knownTags={knownTags} />
        ))}
      </ul>
    </div>
  );
}
