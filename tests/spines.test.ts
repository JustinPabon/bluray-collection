import { describe, expect, it } from "vitest";
import { buildSpineGrid, compressRanges, type SpineRelease } from "@/lib/spines";

let nextId = 1;
const rel = (spine: number, opts: Partial<SpineRelease> = {}): SpineRelease => ({
  id: nextId++,
  spine,
  title: `Spine ${spine}`,
  owned: false,
  wishlisted: false,
  ...opts,
});

describe("buildSpineGrid", () => {
  it("is empty for a line with no releases", () => {
    expect(buildSpineGrid([])).toEqual({ cells: [], ownedCount: 0, gaps: [], overflow: [] });
  });

  it("runs from 1 to the highest spine and marks gaps", () => {
    const grid = buildSpineGrid([rel(2, { owned: true }), rel(5, { owned: true })]);
    expect(grid.cells.map((c) => [c.spine, c.status])).toEqual([
      [1, "missing"],
      [2, "owned"],
      [3, "missing"],
      [4, "missing"],
      [5, "owned"],
    ]);
    expect(grid.ownedCount).toBe(2);
    expect(grid.gaps).toEqual([1, 3, 4]);
  });

  it("tells owned, wishlisted and catalogued-but-unowned apart", () => {
    const grid = buildSpineGrid([rel(1, { owned: true, wishlisted: true }), rel(2, { wishlisted: true }), rel(3)]);
    expect(grid.cells.map((c) => c.status)).toEqual(["owned", "wishlisted", "unowned"]);
    expect(grid.gaps).toEqual([2, 3]);
  });

  it("counts a spine once when several releases share it, owned if any is", () => {
    const original = rel(7, { title: "Original BD" });
    const upgrade = rel(7, { title: "4K upgrade", owned: true });
    const grid = buildSpineGrid([original, upgrade]);
    const cell = grid.cells[6];
    expect(cell.status).toBe("owned");
    expect(cell.releases.map((r) => r.title)).toEqual(["4K upgrade", "Original BD"]);
    expect(grid.ownedCount).toBe(1);
  });

  it("counts multiple owned copies of one spine once", () => {
    const grid = buildSpineGrid([rel(1, { owned: true }), rel(1, { owned: true })]);
    expect(grid.ownedCount).toBe(1);
    expect(grid.cells).toHaveLength(1);
  });

  it("ignores spines below 1 and non-integers", () => {
    const grid = buildSpineGrid([rel(0), rel(-3), rel(2.5), rel(1, { owned: true })]);
    expect(grid.cells.map((c) => c.spine)).toEqual([1]);
  });

  it("sets aside spines above the limit instead of drawing a huge grid", () => {
    const typo = rel(99999, { owned: true });
    const grid = buildSpineGrid([rel(3, { owned: true }), typo], 100);
    expect(grid.cells).toHaveLength(3);
    expect(grid.overflow).toEqual([typo]);
  });
});

describe("compressRanges", () => {
  it.each([
    [[], ""],
    [[4], "4"],
    [[1, 2, 3, 5, 7, 8], "1–3, 5, 7–8"],
    [[9, 3, 2, 2, 1], "1–3, 9"],
  ])("compressRanges(%j) → %s", (nums, expected) => {
    expect(compressRanges(nums)).toBe(expected);
  });
});
