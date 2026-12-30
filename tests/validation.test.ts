import { describe, expect, it } from "vitest";
import {
  copyFieldsSchema,
  formValues,
  labelFormSchema,
  newWatchSchema,
  parseForm,
  releaseFormSchema,
  watchFieldsSchema,
  wishFieldsSchema,
} from "@/lib/validation";

function fd(entries: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.append(k, v);
  return f;
}

const film = { tmdbId: 11, title: "Suspiria", year: 1977, posterUrl: null };
const validRelease = {
  lineId: "3",
  title: "Suspiria",
  format: "4K",
  editionType: "limited",
  films: JSON.stringify([film]),
};

describe("releaseFormSchema", () => {
  it("parses a minimal valid release and normalizes blanks", () => {
    const r = parseForm(releaseFormSchema, fd({ ...validRelease, spineNumber: "", region: "", upc: "" }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.lineId).toBe(3);
    expect(r.data.spineNumber).toBeUndefined();
    expect(r.data.region).toBeUndefined();
    expect(r.data.upc).toBeUndefined();
    expect(r.data.isOop).toBe(false);
    expect(r.data.own).toBe(false);
    expect(r.data.films).toEqual([film]);
    expect(r.data.tags).toEqual([]);
  });

  it("coerces numbers, checkboxes and strips UPC separators", () => {
    const r = parseForm(
      releaseFormSchema,
      fd({ ...validRelease, spineNumber: "1043", limitedQty: "3000", isOop: "on", own: "on", upc: "7 15515-12345 6" }),
    );
    expect(r.ok && r.data).toMatchObject({ spineNumber: 1043, limitedQty: 3000, isOop: true, own: true, upc: "715515123456" });
  });

  it("stores an EAN-13 with a leading zero as the 12-digit UPC-A", () => {
    const r = parseForm(releaseFormSchema, fd({ ...validRelease, upc: "0715515123456" }));
    expect(r.ok && r.data.upc).toBe("715515123456");
  });

  it("takes wishlist fields for a release without a copy", () => {
    const r = parseForm(releaseFormSchema, fd({ ...validRelease, wish: "on", priority: "1", targetPrice: "79.99", notes: "pre-order" }));
    expect(r.ok && r.data).toMatchObject({ own: false, wish: true, priority: 1, targetPrice: 79.99, notes: "pre-order" });
  });

  it("reports field errors", () => {
    const r = parseForm(
      releaseFormSchema,
      fd({ lineId: "", title: "  ", format: "VHS", editionType: "standard", films: "[]", spineNumber: "12a", releaseDate: "2024/01/01" }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual(["films", "format", "lineId", "releaseDate", "spineNumber", "title"]);
    expect(r.errors.films).toBe("Add at least one film");
  });

  it("rejects malformed film JSON", () => {
    const r = parseForm(releaseFormSchema, fd({ ...validRelease, films: "{not json" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.films).toBeDefined();
  });

  it("rejects bad UPCs", () => {
    const r = parseForm(releaseFormSchema, fd({ ...validRelease, upc: "12345" }));
    expect(!r.ok && r.errors.upc).toMatch(/8–14 digits/);
  });
});

describe("copyFieldsSchema", () => {
  it("dedupes and lowercases tags", () => {
    const r = parseForm(copyFieldsSchema, fd({ tags: "Giallo, rewatch, giallo , ,", pricePaid: "24.99" }));
    expect(r.ok && r.data.tags).toEqual(["giallo", "rewatch"]);
    expect(r.ok && r.data.pricePaid).toBe(24.99);
  });

  it("rejects a negative price", () => {
    const r = parseForm(copyFieldsSchema, fd({ pricePaid: "-5" }));
    expect(!r.ok && r.errors.pricePaid).toBeDefined();
  });
});

describe("labelFormSchema", () => {
  it("accepts http(s) websites and treats blank as none", () => {
    expect(parseForm(labelFormSchema, fd({ name: "Arrow", website: "https://www.arrowfilms.com" })).ok).toBe(true);
    const blank = parseForm(labelFormSchema, fd({ name: "Arrow", website: "  " }));
    expect(blank.ok && blank.data.website).toBeUndefined();
  });

  it("rejects non-web URLs, since the website is rendered as a link", () => {
    for (const website of ["javascript:alert(1)", "ftp://example.com", "data:text/html,hi"]) {
      const r = parseForm(labelFormSchema, fd({ name: "Arrow", website }));
      expect(r.ok ? null : r.errors.website).toBe("Must be an http(s) URL");
    }
  });
});

describe("wishFieldsSchema", () => {
  it("defaults to medium priority with no target price", () => {
    const r = parseForm(wishFieldsSchema, fd({ priority: "", targetPrice: "", notes: " " }));
    expect(r.ok && r.data).toEqual({ priority: 3 });
  });

  it("rejects an unknown priority and a bad price", () => {
    const r = parseForm(wishFieldsSchema, fd({ priority: "6", targetPrice: "cheap" }));
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["priority", "targetPrice"]);
  });
});

describe("watch schemas", () => {
  it("needs only a date; rating and copy are optional", () => {
    const r = parseForm(watchFieldsSchema, fd({ watchedOn: "2026-03-01", rating: "", copyId: "" }));
    expect(r.ok && r.data).toEqual({ watchedOn: "2026-03-01" });
  });

  it("rejects a missing or impossible date and an out-of-range rating", () => {
    for (const watchedOn of ["", "2026-02-30"]) {
      const r = parseForm(watchFieldsSchema, fd({ watchedOn, rating: "11" }));
      expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["rating", "watchedOn"]);
    }
  });

  it("needs a film for a new watch", () => {
    const r = parseForm(newWatchSchema, fd({ watchedOn: "2026-03-01", filmId: "" }));
    expect(!r.ok && r.errors.filmId).toBe("Choose a film");
  });
});

describe("formValues", () => {
  it("keeps string fields and drops React action internals", () => {
    const f = fd({ title: "X", $ACTION_ID_abc: "" });
    f.append("file", new Blob(["x"]));
    expect(formValues(f)).toEqual({ title: "X" });
  });
});
