import { describe, expect, it } from "vitest";
import { isSameFilm } from "@/lib/films";

describe("isSameFilm", () => {
  const tmdb = { title: "Suspiria", year: 1977 };

  it("ignores case and spacing, and allows a year's difference", () => {
    expect(isSameFilm({ title: " suspiria ", year: 1977 }, tmdb)).toBe(true);
    expect(isSameFilm({ title: "Suspiria", year: 1978 }, tmdb)).toBe(true);
  });

  it("tells a remake or another film apart", () => {
    expect(isSameFilm({ title: "Suspiria", year: 2018 }, tmdb)).toBe(false);
    expect(isSameFilm({ title: "Inferno", year: 1977 }, tmdb)).toBe(false);
  });

  it("doesn't guess without a year", () => {
    expect(isSameFilm({ title: "Suspiria", year: null }, tmdb)).toBe(false);
  });
});
