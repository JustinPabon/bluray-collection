import Link from "next/link";
import { Suspense } from "react";
import { ReleaseForm } from "@/components/release-form";
import { getLabelsWithLines } from "@/lib/queries";
import { isTmdbConfigured } from "@/lib/tmdb";

export default function NewReleasePage() {
  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Add a release</h1>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <NewRelease />
      </Suspense>
    </div>
  );
}

async function NewRelease() {
  const labels = await getLabelsWithLines();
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
  return (
    <>
      {!isTmdbConfigured() && (
        <p className="card p-3 text-sm text-muted">
          TMDB search is off because <code className="font-mono">TMDB_API_KEY</code> isn&apos;t set. You can still
          add films manually.
        </p>
      )}
      <ReleaseForm labels={labels} />
    </>
  );
}
