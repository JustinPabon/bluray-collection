import { describe, expect, it } from "vitest";
import { arrangeShelf, parseShelfSort, type ShelfItem } from "@/lib/shelf";

let nextId = 1;
function item(
  title: string,
  opts: {
    label?: string;
    line?: string;
    spine?: number | null;
    spines?: boolean;
    films?: { year: number | null; directors: string[] }[];
  } = {},
): ShelfItem {
  return {
    release: { id: nextId++, title, spineNumber: opts.spine ?? null },
    labelName: opts.label ?? "Criterion",
    lineName: opts.line ?? "The Criterion Collection",
    hasSpineNumbers: opts.spines ?? true,
    films: opts.films ?? [],
  };
}

const view = (groups: ReturnType<typeof arrangeShelf>) =>
  groups.map((g) => [g.heading, g.items.map((i) => i.release.title)]);

describe("parseShelfSort", () => {
  it("accepts known sorts and defaults to label", () => {
    expect(parseShelfSort("year")).toBe("year");
    expect(parseShelfSort(["director", "year"])).toBe("director");
    expect(parseShelfSort("rating")).toBe("label");
    expect(parseShelfSort(undefined)).toBe("label");
  });
});

describe("arrangeShelf", () => {
  it("by label: groups label · line, spine order, unnumbered last", () => {
    const items = [
      item("Suspiria", { label: "Arrow Films", line: "Arrow Video", spine: 101 }),
      item("Unnumbered", { label: "Arrow Films", line: "Arrow Video", spine: null }),
      item("Deep Red", { label: "Arrow Films", line: "Arrow Video", spine: 9 }),
      item("Seven Samurai", { spine: 2 }),
      item("Vinegar Pick", { label: "Vinegar Syndrome", line: "Vinegar Syndrome", spines: false, spine: 5 }),
    ];
    expect(view(arrangeShelf(items, "label"))).toEqual([
      ["Arrow Films · Arrow Video", ["Deep Red", "Suspiria", "Unnumbered"]],
      ["Criterion · The Criterion Collection", ["Seven Samurai"]],
      ["Vinegar Syndrome", ["Vinegar Pick"]],
    ]);
  });

  it("by label: spine numbers on a line without spines are ignored (title order)", () => {
    const items = [
      item("Zombi", { line: "Plain", spines: false, spine: 1 }),
      item("Alien", { line: "Plain", spines: false, spine: 2 }),
    ];
    expect(view(arrangeShelf(items, "label"))[0][1]).toEqual(["Alien", "Zombi"]);
  });

  it("by director: alphabetical by primary director, then year; unknown last", () => {
    const items = [
      item("Tenebrae", { films: [{ year: 1982, directors: ["Dario Argento"] }] }),
      item("No credits", { films: [] }),
      item("Deep Red", { films: [{ year: 1975, directors: ["Dario Argento"] }] }),
      item("Ran", { films: [{ year: 1985, directors: ["Akira Kurosawa"] }] }),
    ];
    expect(view(arrangeShelf(items, "director"))).toEqual([
      ["Akira Kurosawa", ["Ran"]],
      ["Dario Argento", ["Deep Red", "Tenebrae"]],
      ["Unknown director", ["No credits"]],
    ]);
  });

  it("by director: skips films with no director, such as ones added by hand", () => {
    const films = [
      { year: null, directors: [] },
      { year: 1983, directors: ["David Cronenberg"] },
    ];
    expect(view(arrangeShelf([item("Videodrome", { films })], "director"))).toEqual([
      ["David Cronenberg", ["Videodrome"]],
    ]);
  });

  it("by year: decades ascending, box sets use their earliest film, unknown last", () => {
    const items = [
      item("Box Set", { films: [{ year: 1988, directors: [] }, { year: 1979, directors: [] }] }),
      item("Undated", { films: [{ year: null, directors: [] }] }),
      item("Ugetsu", { films: [{ year: 1953, directors: [] }] }),
      item("Alien", { films: [{ year: 1979, directors: [] }] }),
    ];
    expect(view(arrangeShelf(items, "year"))).toEqual([
      ["1950s", ["Ugetsu"]],
      ["1970s", ["Alien", "Box Set"]],
      ["Unknown year", ["Undated"]],
    ]);
  });
});
