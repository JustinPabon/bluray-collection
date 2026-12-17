import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReleaseForm } from "@/components/release-form";
import { getLabelsWithLines, getRelease } from "@/lib/queries";
import { parseId } from "@/lib/ids";

export default function EditReleasePage(props: PageProps<"/releases/[id]/edit">) {
  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Edit release</h1>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <EditRelease params={props.params} />
      </Suspense>
    </div>
  );
}

async function EditRelease({ params }: Pick<PageProps<"/releases/[id]/edit">, "params">) {
  const id = parseId((await params).id);
  if (!id) notFound();
  const [detail, labels] = await Promise.all([getRelease(id), getLabelsWithLines()]);
  if (!detail) notFound();

  return (
    <ReleaseForm
      labels={labels}
      release={detail.release}
      films={detail.films.map((f) => ({
        tmdbId: f.tmdbId,
        title: f.title,
        year: f.year,
        originalTitle: f.originalTitle,
        posterUrl: f.posterUrl,
      }))}
    />
  );
}
