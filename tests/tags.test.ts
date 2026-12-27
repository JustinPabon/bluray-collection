import { describe, expect, it } from "vitest";
import { applyTag, splitTagInput, suggestTags } from "@/lib/tags";

const known = ["giallo", "rewatch", "horror", "gift", "noir"]; // most-used first

describe("splitTagInput", () => {
  it("separates finished tags from the one being typed", () => {
    expect(splitTagInput("Giallo, horror, re")).toEqual({ done: ["giallo", "horror"], partial: "re" });
    expect(splitTagInput("giallo, ")).toEqual({ done: ["giallo"], partial: "" });
    expect(splitTagInput("")).toEqual({ done: [], partial: "" });
  });
});

describe("suggestTags", () => {
  it("offers every unused tag, keeping most-used order, when nothing is being typed", () => {
    expect(suggestTags("", known)).toEqual(known);
    expect(suggestTags("giallo, ", known)).toEqual(["rewatch", "horror", "gift", "noir"]);
  });

  it("filters by the partial tag, prefix matches first", () => {
    expect(suggestTags("g", known)).toEqual(["giallo", "gift"]);
    expect(suggestTags("ho", known)).toEqual(["horror"]);
    expect(suggestTags("o", known)).toEqual(["giallo", "horror", "noir"]); // no prefix match; substring, in known order
    expect(suggestTags("r", known)).toEqual(["rewatch", "horror", "noir"]);
  });

  it("doesn't offer a tag that is already typed in full", () => {
    expect(suggestTags("horror", known)).not.toContain("horror");
  });

  it("respects the limit", () => {
    expect(suggestTags("", known, 2)).toEqual(["giallo", "rewatch"]);
  });
});

describe("applyTag", () => {
  it("replaces the partial tag and leaves room for the next one", () => {
    expect(applyTag("horror, gi", "giallo")).toBe("horror, giallo, ");
    expect(applyTag("", "noir")).toBe("noir, ");
    expect(applyTag("noir, ", "noir")).toBe("noir, ");
  });
});
