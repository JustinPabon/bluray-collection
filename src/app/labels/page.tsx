import Link from "next/link";
import { Suspense } from "react";
import { setLineSpines } from "@/app/actions";
import { AddLabelForm, AddLineForm } from "@/components/label-forms";
import { getLabelsWithLines } from "@/lib/queries";

export default function LabelsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Labels &amp; lines</h1>
      <p className="max-w-2xl text-sm text-muted">
        A <em>line</em> is a numbered or branded series within a label (e.g. Arrow Video vs. Arrow Academy). Spine
        numbers are tracked per line.
      </p>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Labels />
      </Suspense>
    </div>
  );
}

/** Only link http(s) URLs, so a stored value can never become a javascript: link. */
function isWebUrl(url: string | null): url is string {
  return !!url && /^https?:\/\//i.test(url);
}

async function Labels() {
  const groups = await getLabelsWithLines();
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <ul className="space-y-3">
        {groups.length === 0 && <li className="text-sm text-muted">No labels yet.</li>}
        {groups.map(({ label, lines }) => (
          <li key={label.id} className="card p-4">
            <div className="flex items-baseline justify-between gap-2">
              <Link href={`/?label=${label.id}`} className="font-semibold hover:underline">
                {label.name}
              </Link>
              <span className="text-xs text-muted">
                {label.country}
                {label.country && isWebUrl(label.website) && " · "}
                {isWebUrl(label.website) && (
                  <a
                    href={label.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-dotted underline-offset-2 hover:text-foreground"
                  >
                    {label.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                  </a>
                )}
              </span>
            </div>
            <ul className="mt-2 divide-y divide-border text-sm">
              {lines.length === 0 && <li className="py-2 text-muted">No lines yet.</li>}
              {lines.map((ln) => (
                <li key={ln.id} className="flex items-center justify-between py-2">
                  <span>{ln.name}</span>
                  <form action={setLineSpines.bind(null, ln.id, !ln.hasSpineNumbers)}>
                    <button
                      type="submit"
                      className="chip cursor-pointer hover:text-foreground"
                      title="Toggle whether this line uses spine numbers"
                    >
                      {ln.hasSpineNumbers ? "spine-numbered" : "no spines"}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <div className="space-y-4">
        <AddLabelForm />
        <AddLineForm labels={groups.map((g) => g.label)} />
      </div>
    </div>
  );
}
