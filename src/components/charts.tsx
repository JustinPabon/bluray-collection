/**
 * Small server-rendered charts, no client JS and no charting dependency.
 * One series, one hue (--series-1); values stay in text colors; tooltips enhance but never gate a value
 * (BarList prints every value; ColumnChart has a table view).
 */

export type BarDatum = { name: string; value: number; valueLabel: string; detail?: string };

/** Ranked horizontal bars: magnitude by category. Every row prints its value, so it doubles as its own table. */
export function BarList({ data, label }: { data: BarDatum[]; label: string }) {
  const max = Math.max(0, ...data.map((d) => d.value));
  return (
    <ul aria-label={label} className="space-y-1">
      {data.map((d) => (
        <li
          key={d.name}
          title={d.detail ? `${d.name}: ${d.valueLabel} · ${d.detail}` : `${d.name}: ${d.valueLabel}`}
          className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 rounded px-1 py-1 text-sm hover:bg-grid/60"
        >
          <span className="truncate">{d.name}</span>
          <span className="h-2.5 overflow-hidden" aria-hidden>
            <span
              className="block h-full rounded-r-[4px] bg-series-1"
              style={{ width: max > 0 ? `${Math.max((d.value / max) * 100, d.value > 0 ? 1 : 0)}%` : 0 }}
            />
          </span>
          <span className="text-right text-muted tabular-nums">{d.valueLabel}</span>
        </li>
      ))}
    </ul>
  );
}

/** Rounds up to 1, 2 or 5 × 10ⁿ so the axis gets readable ticks. */
export function niceCeil(n: number): number {
  if (n <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(n));
  const step = [1, 2, 5, 10].find((s) => s * mag >= n)!;
  return step * mag;
}

export type ColumnDatum = {
  key: string;
  value: number;
  /** Axis label under the column; empty to skip (keeps dense axes readable). */
  tick: string;
  /** Tooltip lines, shown on hover and keyboard focus. */
  tooltip: string[];
};

/** Vertical columns over time with a hairline grid, per-column hover/focus tooltip, and a table view. */
export function ColumnChart({
  data,
  label,
  table,
}: {
  data: ColumnDatum[];
  label: string;
  table: { headers: string[]; rows: string[][] };
}) {
  const top = niceCeil(Math.max(0, ...data.map((d) => d.value)));
  const ticks = top <= 4 ? Array.from({ length: top + 1 }, (_, i) => i) : [0, top / 2, top];

  return (
    <figure className="space-y-3">
      {/* pt-3: room for the top tick label, which is centred on the top gridline. */}
      <div className="flex gap-2 pt-3" role="img" aria-label={label}>
        {/* y-axis ticks */}
        <div className="relative h-40 w-6 shrink-0 text-right text-xs text-muted tabular-nums" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ bottom: `${(t / top) * 100}%` }}>
              {t}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-40 border-b border-muted/50">
            {ticks.slice(1).map((t) => (
              <div
                key={t}
                className="absolute inset-x-0 border-t border-grid"
                style={{ bottom: `${(t / top) * 100}%` }}
                aria-hidden
              />
            ))}
            <div className="absolute inset-0 flex items-end gap-0.5">
              {data.map((d) => (
                <div
                  key={d.key}
                  tabIndex={0}
                  aria-label={d.tooltip.join(", ")}
                  className="group relative flex h-full flex-1 items-end outline-none"
                >
                  <div className="absolute inset-0 rounded-sm group-hover:bg-grid/50 group-focus:bg-grid/50" />
                  {d.value > 0 && (
                    <div
                      className="relative mx-auto w-full max-w-8 rounded-t-[4px] bg-series-1"
                      style={{ height: `${(d.value / top) * 100}%` }}
                    />
                  )}
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border border-border bg-surface px-2 py-1 text-xs whitespace-nowrap shadow-sm group-hover:block group-focus:block">
                    {d.tooltip.map((line, i) => (
                      <div key={i} className={i === 0 ? "font-medium" : "text-muted"}>
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1 flex gap-0.5 text-[11px] text-muted" aria-hidden>
            {data.map((d) => (
              <span key={d.key} className="flex-1 overflow-visible text-center whitespace-nowrap">
                {d.tick}
              </span>
            ))}
          </div>
        </div>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted hover:text-foreground">Show as table</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-xs text-muted">
            <tr>
              {table.headers.map((h, i) => (
                <th key={h} className={`py-1 font-medium ${i > 0 ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {table.rows.map((row) => (
              <tr key={row[0]}>
                {row.map((cell, i) => (
                  <td key={i} className={`py-1 ${i > 0 ? "text-right" : ""}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
