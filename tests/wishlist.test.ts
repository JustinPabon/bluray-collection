import { describe, expect, it } from "vitest";
import { combineWishes, editionText, priorityText } from "@/lib/wishlist";

const edition = {
  labelName: "Arrow Films",
  lineName: "Arrow Video",
  hasSpineNumbers: true,
  spineNumber: 101,
  format: "4K",
  editionType: "limited",
};

describe("editionText", () => {
  it("joins label, line, spine, format and a non-standard edition", () => {
    expect(editionText(edition)).toBe("Arrow Films · Arrow Video #101 · 4K · limited");
  });

  it("drops a repeated label name, a spine on an unnumbered line and the standard edition", () => {
    expect(
      editionText({ ...edition, labelName: "Kino", lineName: "Kino", hasSpineNumbers: false, editionType: "standard" }),
    ).toBe("Kino · 4K");
  });
});

describe("priorityText", () => {
  it("names known priorities and falls back to the number", () => {
    expect(priorityText(1)).toBe("Must have");
    expect(priorityText(9)).toBe("Priority 9");
  });
});

describe("combineWishes", () => {
  const keep = { priority: 3, targetPrice: 25, notes: "TMDB note" };
  const other = { priority: 1, targetPrice: 30, notes: "Typed note" };

  it("takes the higher priority, the kept wish's price and both notes", () => {
    expect(combineWishes(keep, other)).toEqual({ priority: 1, targetPrice: 25, notes: "TMDB note\nTyped note" });
  });

  it("fills in what the kept wish lacks and doesn't repeat a note", () => {
    expect(combineWishes({ priority: 2, targetPrice: null, notes: null }, other)).toEqual({ ...other, priority: 1 });
    expect(combineWishes(keep, { ...other, notes: "TMDB note" }).notes).toBe("TMDB note");
  });
});
