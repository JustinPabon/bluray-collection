import { describe, expect, it } from "vitest";
import { parseFilters } from "@/lib/filters";
import { parseId } from "@/lib/ids";

describe("parseFilters", () => {
  it("keeps valid values", () => {
    expect(
      parseFilters({ q: " argento ", label: "4", format: "4K", edition: "box set", tag: "Giallo", owned: "owned" }),
    ).toEqual({ q: "argento", labelId: 4, format: "4K", edition: "box set", tag: "giallo", owned: "owned" });
  });

  it("drops unknown or malformed values", () => {
    expect(parseFilters({ q: "", label: "abc", format: "VHS", edition: "deluxe", owned: "maybe" })).toEqual({
      q: undefined,
      labelId: undefined,
      format: undefined,
      edition: undefined,
      tag: undefined,
      owned: undefined,
    });
  });

  it("uses the first value of repeated params", () => {
    expect(parseFilters({ format: ["BD", "4K"] }).format).toBe("BD");
  });
});

describe("parseId", () => {
  it.each([
    ["42", 42],
    ["0", null],
    ["-1", null],
    ["1.5", null],
    ["abc", null],
    ["99999999999999999999", null],
  ])("parseId(%s) → %s", (raw, expected) => {
    expect(parseId(raw)).toBe(expected);
  });
});
