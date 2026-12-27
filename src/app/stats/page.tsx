import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarList, ColumnChart, type BarDatum } from "@/components/charts";
import { getStats } from "@/lib/queries";
import { formatMoney, monthLabel } from "@/lib/stats";

export const metadata: Metadata = { title: "Stats · Shelf" };

export default function StatsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Stats</h1>
      <Suspense fallback={<p className="text-sm text-muted">Crunching numbers…</p>}>
        <StatsView />
      </Suspense>
    </div>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const copiesText = (n: number, prefix = "") => plural(n, `${prefix}copy`, `${prefix}copies`);

type CountRow = { name: string; copies: number; spent: number };

function toBars(rows: CountRow[]): BarDatum[] {
  return rows.map((r) => ({
    name: r.name,
    value: r.copies,
    valueLabel: r.copies.toLocaleString(),
    detail: r.spent > 0 ? `${formatMoney(r.spent)} spent` : undefined,
  }));
}

async function StatsView() {
  const s = await getStats();

  if (s.copies === 0) {
    return (
      <div className="card p-8 text-center text-sm text-muted">
        No copies yet, so nothing to count.{" "}
        <Link href="/releases/new" className="text-accent underline">
          Add a release you own
        </Link>
        .
      </div>
    );
  }

  const unpriced = s.copies - s.priced;
  const undated = s.copies - s.dated;
  const activeMonths = s.months.filter((m) => m.copies > 0).length;

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Copies" value={s.copies.toLocaleString()} note={plural(s.releases, "release")} />
        <Tile label="Films" value={s.films.toLocaleString()} note="distinct, across owned releases" />
        <Tile
          label="Total spent"
          value={formatMoney(s.spent)}
          note={unpriced > 0 ? `${copiesText(unpriced)} without a price` : "every copy priced"}
        />
        <Tile
          label="Average per copy"
          value={s.priced > 0 ? formatMoney(s.spent / s.priced) : "—"}
          note={s.priced > 0 ? `over ${copiesText(s.priced, "priced ")}` : "no prices yet"}
        />
      </dl>

      <section className="card space-y-3 p-4">
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Acquisitions per month</h2>
          <span className="text-xs text-muted">
            Copies by acquired date
            {undated > 0 && ` · ${copiesText(undated)} with no date not shown`}
          </span>
        </header>
        {activeMonths === 0 ? (
          <p className="text-sm text-muted">No copies have an acquired date in this window yet.</p>
        ) : (
          <ColumnChart
            label={`Copies acquired per month, ${monthLabel(s.months[0].month)} to ${monthLabel(s.months.at(-1)!.month)}`}
            data={s.months.map((m, i) => {
              // Label every other month, and January with its year, so the axis stays readable.
              const short = monthLabel(m.month, true);
              const tick = m.month.endsWith("-01") ? `${short} ’${m.month.slice(2, 4)}` : i % 2 === 0 ? short : "";
              return {
                key: m.month,
                value: m.copies,
                tick,
                tooltip: [
                  monthLabel(m.month),
                  copiesText(m.copies),
                  ...(m.spent > 0 ? [`${formatMoney(m.spent)} spent`] : []),
                ],
              };
            })}
            table={{
              headers: ["Month", "Copies", "Spent"],
              rows: s.months.map((m) => [monthLabel(m.month), String(m.copies), m.spent > 0 ? formatMoney(m.spent) : "—"]),
            }}
          />
        )}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card space-y-3 p-4">
          <h2 className="font-semibold">Copies per label</h2>
          <BarList label="Copies per label" data={toBars(s.byLabel)} />
          <SpendTable rows={s.byLabel} first="Label" />
        </section>
        <div className="space-y-6">
          <section className="card space-y-3 p-4">
            <h2 className="font-semibold">Format</h2>
            <BarList label="Copies per format" data={toBars(s.byFormat)} />
          </section>
          <section className="card space-y-3 p-4">
            <h2 className="font-semibold">Edition</h2>
            <BarList label="Copies per edition type" data={toBars(s.byEdition)} />
          </section>
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card p-4">
      <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tracking-tight">{value}</dd>
      <dd className="mt-1 text-xs text-muted">{note}</dd>
    </div>
  );
}

/** The spend figures behind the label bars (the bars only carry counts; one measure per chart). */
function SpendTable({ rows, first }: { rows: CountRow[]; first: string }) {
  if (!rows.some((r) => r.spent > 0)) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted hover:text-foreground">Spend by {first.toLowerCase()}</summary>
      <table className="mt-2 w-full text-left tabular-nums">
        <thead className="text-xs text-muted">
          <tr>
            <th className="py-1 font-medium">{first}</th>
            <th className="py-1 text-right font-medium">Copies</th>
            <th className="py-1 text-right font-medium">Spent</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.name}>
              <td className="py-1">{r.name}</td>
              <td className="py-1 text-right">{r.copies}</td>
              <td className="py-1 text-right">{formatMoney(r.spent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
