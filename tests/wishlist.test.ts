import { describe, expect, it } from "vitest";
import { editionText, priorityText } from "@/lib/wishlist";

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
