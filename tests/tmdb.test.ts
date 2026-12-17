import { describe, expect, it } from "vitest";
import { parseMovieDetails, parseSearchResults } from "@/lib/tmdb";

describe("parseSearchResults", () => {
  it("maps results and drops malformed entries", () => {
    const out = parseSearchResults({
      results: [
        { id: 11, title: "Suspiria", original_title: "Suspiria", release_date: "1977-02-01", poster_path: "/a.jpg" },
        { id: 12, title: "Tokyo Story", original_title: "東京物語", release_date: "", poster_path: null },
        { title: "no id" },
        { id: 13 },
      ],
    });
    expect(out).toEqual([
      {
        tmdbId: 11,
        title: "Suspiria",
        originalTitle: null,
        year: 1977,
        posterUrl: "https://image.tmdb.org/t/p/w342/a.jpg",
      },
      { tmdbId: 12, title: "Tokyo Story", originalTitle: "東京物語", year: null, posterUrl: null },
    ]);
  });

  it("returns [] for unexpected payloads", () => {
    expect(parseSearchResults(null)).toEqual([]);
    expect(parseSearchResults({ status_message: "Invalid API key" })).toEqual([]);
  });
});

describe("parseMovieDetails", () => {
  it("extracts unique directors and runtime", () => {
    const d = parseMovieDetails({
      id: 5,
      title: "The Man Who Fell to Earth",
      release_date: "1976-03-18",
      runtime: 139,
      credits: {
        crew: [
          { job: "Director", name: "Nicolas Roeg" },
          { job: "Director", name: "Nicolas Roeg" },
          { job: "Producer", name: "Someone Else" },
        ],
      },
    });
    expect(d.directors).toEqual(["Nicolas Roeg"]);
    expect(d.runtime).toBe(139);
    expect(d.year).toBe(1976);
  });

  it("treats a zero runtime as unknown and throws on garbage", () => {
    expect(parseMovieDetails({ id: 1, title: "X", runtime: 0 }).runtime).toBeNull();
    expect(() => parseMovieDetails({})).toThrow();
  });
});
