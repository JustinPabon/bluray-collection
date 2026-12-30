import { describe, expect, it } from "vitest";
import { todayLocal } from "@/lib/dates";
import { parseWatchView, RATINGS, starsText } from "@/lib/watches";

describe("starsText", () => {
  it("shows half-stars", () => {
    expect([1, 2, 7, 10].map(starsText)).toEqual(["½", "★", "★★★½", "★★★★★"]);
  });

  it("covers ten ratings, best first", () => {
    expect(RATINGS).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  });
});

describe("parseWatchView", () => {
  it("defaults to the log", () => {
    expect(parseWatchView("unwatched")).toBe("unwatched");
    expect(parseWatchView(undefined)).toBe("log");
    expect(parseWatchView("nope")).toBe("log");
  });
});

describe("todayLocal", () => {
  it("uses the local calendar day, zero-padded", () => {
    expect(todayLocal(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});
