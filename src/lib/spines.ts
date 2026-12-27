/** Spine-gap computation for spine-numbered lines. Pure: no database access, so it is unit-tested directly. */

export type SpineRelease = {
  id: number;
  spine: number;
  title: string;
  /** At least one copy of this release is owned. */
  owned: boolean;
  /** On the wishlist, either as this release or as one of its films ("any edition"). */
  wishlisted: boolean;
};

/**
 * owned: some release at this spine has a copy.
 * wishlisted: none owned, but one is wishlisted.
 * unowned: a release at this spine is in the catalog but neither owned nor wishlisted.
 * missing: no release with this spine has been entered yet.
 */
export type SpineStatus = "owned" | "wishlisted" | "unowned" | "missing";

export type SpineCell = { spine: number; status: SpineStatus; releases: SpineRelease[] };

export type SpineGrid = {
  cells: SpineCell[];
  /** Distinct spines with an owned copy. */
  ownedCount: number;
  /** Spines with no owned copy, from 1 to the highest known spine. */
  gaps: number[];
  /** Releases whose spine is above `limit` and so not drawn (almost always a typo). */
  overflow: SpineRelease[];
};

/** Upper bound on cells drawn per line, so a mistyped spine like 99999 can't render a huge grid. */
export const SPINE_GRID_LIMIT = 2000;

/**
 * Builds the grid for one line, from spine 1 to the highest spine among `releases`.
 * Several releases may share a spine (a reissue or 4K upgrade usually keeps it); a spine counts as owned if any is.
 * Spines below 1 or non-integers are ignored.
 */
export function buildSpineGrid(releases: SpineRelease[], limit = SPINE_GRID_LIMIT): SpineGrid {
  const bySpine = new Map<number, SpineRelease[]>();
  const overflow: SpineRelease[] = [];
  for (const r of releases) {
    if (!Number.isInteger(r.spine) || r.spine < 1) continue;
    if (r.spine > limit) {
      overflow.push(r);
      continue;
    }
    const list = bySpine.get(r.spine) ?? [];
    list.push(r);
    bySpine.set(r.spine, list);
  }

  let max = 0;
  for (const s of bySpine.keys()) if (s > max) max = s;

  const cells: SpineCell[] = [];
  const gaps: number[] = [];
  let ownedCount = 0;
  for (let spine = 1; spine <= max; spine++) {
    // Owned editions first, so the cell links to the copy you actually have.
    const rs = (bySpine.get(spine) ?? []).sort((a, b) => Number(b.owned) - Number(a.owned) || a.id - b.id);
    const status: SpineStatus = rs.some((r) => r.owned)
      ? "owned"
      : rs.some((r) => r.wishlisted)
        ? "wishlisted"
        : rs.length
          ? "unowned"
          : "missing";
    if (status === "owned") ownedCount++;
    else gaps.push(spine);
    cells.push({ spine, status, releases: rs });
  }

  return { cells, ownedCount, gaps, overflow };
}

/** Compresses spine numbers into readable ranges: [1,2,3,5,7,8] → "1–3, 5, 7–8". */
export function compressRanges(nums: number[]): string {
  const sorted = [...new Set(nums)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    while (i + 1 < sorted.length && sorted[i + 1] === sorted[i] + 1) i++;
    parts.push(start === sorted[i] ? `${start}` : `${start}–${sorted[i]}`);
  }
  return parts.join(", ");
}
