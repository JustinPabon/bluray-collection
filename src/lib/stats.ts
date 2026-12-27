/** Helpers for the Stats page. Pure, so they are unit-tested directly. */

export type MonthTotal = { month: string; copies: number; spent: number };

/** Shortest and longest window of months the acquisitions chart shows. */
export const MIN_MONTHS = 12;
export const MAX_MONTHS = 24;

const MONTH_RE = /^(\d{4})-(\d{2})$/;

/** "2026-03" → months since year 0, for arithmetic. */
function monthIndex(month: string): number {
  const m = MONTH_RE.exec(month);
  if (!m) throw new Error(`Bad month: ${month}`);
  return Number(m[1]) * 12 + Number(m[2]) - 1;
}

function monthFromIndex(i: number): string {
  return `${String(Math.floor(i / 12)).padStart(4, "0")}-${String((i % 12) + 1).padStart(2, "0")}`;
}

export function toMonth(d: Date): string {
  return monthFromIndex(d.getFullYear() * 12 + d.getMonth());
}

/**
 * A continuous run of months ending at `current` (or at the latest data month, if later), with zeros for empty
 * months. The window starts at the first acquisition, clamped to between MIN_MONTHS and MAX_MONTHS long.
 */
export function fillMonths(rows: MonthTotal[], current: string): MonthTotal[] {
  const valid = rows.filter((r) => MONTH_RE.test(r.month));
  const byMonth = new Map(valid.map((r) => [r.month, r]));
  const idx = valid.map((r) => monthIndex(r.month));
  const end = Math.max(monthIndex(current), ...idx);
  const first = idx.length ? Math.min(...idx) : end;
  const span = Math.min(MAX_MONTHS, Math.max(MIN_MONTHS, end - first + 1));

  const out: MonthTotal[] = [];
  for (let i = end - span + 1; i <= end; i++) {
    const month = monthFromIndex(i);
    out.push(byMonth.get(month) ?? { month, copies: 0, spent: 0 });
  }
  return out;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-03" → "Mar 2026" (or "Mar" with short). */
export function monthLabel(month: string, short = false): string {
  const i = monthIndex(month);
  const name = MONTH_NAMES[i % 12];
  return short ? name : `${name} ${Math.floor(i / 12)}`;
}

export function formatMoney(n: number): string {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
