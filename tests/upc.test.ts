import { afterEach, describe, expect, it, vi } from "vitest";
import {
  guessFromProduct,
  hasValidCheckDigit,
  lookupUpcItemDb,
  normalizeUpc,
  parseUpcItemDb,
  resolveBarcode,
  upcVariants,
  UpcRateLimitError,
  type BarcodeStore,
  type CachedLookup,
  type KnownRelease,
  type LineOption,
  type ProductHint,
} from "@/lib/upc";

const LINES: LineOption[] = [
  { lineId: 1, labelName: "Criterion", lineName: "Criterion Collection" },
  { lineId: 2, labelName: "Arrow", lineName: "Arrow Video" },
  { lineId: 3, labelName: "Arrow", lineName: "Arrow Academy" },
  { lineId: 4, labelName: "Vinegar Syndrome", lineName: "Vinegar Syndrome" },
  { lineId: 5, labelName: "Eureka", lineName: "Masters of Cinema" },
];

describe("normalizeUpc", () => {
  it("strips spaces and dashes and folds EAN-13/GTIN-14 with leading zeros into UPC-A", () => {
    expect(normalizeUpc(" 7155-1511 3013 ")).toBe("71551511301" + "3");
    expect(normalizeUpc("0715515113013")).toBe("715515113013");
    expect(normalizeUpc("00715515113013")).toBe("715515113013");
    expect(normalizeUpc("5027035022574")).toBe("5027035022574"); // a real EAN-13 stays as is
  });

  it("rejects non-digits and wrong lengths", () => {
    expect(normalizeUpc("abc")).toBeNull();
    expect(normalizeUpc("1234567")).toBeNull();
    expect(normalizeUpc("123456789012345")).toBeNull();
  });

  it("lists every spelling a UPC-A may have been saved under", () => {
    expect(upcVariants("715515113013")).toEqual(["715515113013", "0715515113013", "00715515113013"]);
    expect(upcVariants("5027035022574")).toEqual(["5027035022574"]);
  });
});

describe("hasValidCheckDigit", () => {
  it("accepts valid UPC-A, EAN-13 and EAN-8 codes", () => {
    expect(hasValidCheckDigit("036000291452")).toBe(true); // UPC-A
    expect(hasValidCheckDigit("4006381333931")).toBe(true); // EAN-13
    expect(hasValidCheckDigit("96385074")).toBe(true); // EAN-8
  });

  it("rejects a typo", () => {
    expect(hasValidCheckDigit("036000291453")).toBe(false);
    expect(hasValidCheckDigit("4006381333932")).toBe(false);
    expect(hasValidCheckDigit("12345")).toBe(false);
  });
});

describe("parseUpcItemDb", () => {
  it("takes the first item with a title", () => {
    expect(
      parseUpcItemDb({
        code: "OK",
        items: [{ title: "" }, { title: " Suspiria (4K UHD) ", brand: "Synapse Films" }],
      }),
    ).toEqual({ title: "Suspiria (4K UHD)", brand: "Synapse Films" });
  });

  it("returns null for empty or odd payloads", () => {
    expect(parseUpcItemDb({ code: "OK", total: 0, items: [] })).toBeNull();
    expect(parseUpcItemDb({ code: "INVALID_UPC" })).toBeNull();
    expect(parseUpcItemDb(null)).toBeNull();
  });
});

describe("guessFromProduct", () => {
  it("pulls title, year, format and line out of a Criterion listing", () => {
    expect(
      guessFromProduct(
        { title: "Seven Samurai (Criterion Collection) (1954) [Blu-ray]", brand: "Criterion Collection" },
        LINES,
      ),
    ).toEqual({ title: "Seven Samurai", year: 1954, format: "BD", editionType: null, lineId: 1 });
  });

  it("handles 4K combo packs, limited editions and trailing format words", () => {
    const g = guessFromProduct(
      { title: "Deep Red - Limited Edition 4K Ultra HD + Blu-ray", brand: "Arrow Video" },
      LINES,
    );
    expect(g).toMatchObject({ title: "Deep Red", format: "4K+BD", editionType: "limited", lineId: 2 });
  });

  it("recognizes steelbooks and keeps brackets that belong to the title", () => {
    const g = guessFromProduct({ title: "Blade Runner (The Final Cut) Steelbook Blu-ray", brand: null }, LINES);
    expect(g).toMatchObject({ title: "Blade Runner (The Final Cut)", format: "BD", editionType: "steelbook", lineId: null });
  });

  it("matches a label with one line, but not a label with several", () => {
    expect(guessFromProduct({ title: "Liquid Sky", brand: "Vinegar Syndrome" }, LINES).lineId).toBe(4);
    expect(guessFromProduct({ title: "Some Film", brand: "Arrow" }, LINES).lineId).toBeNull();
    expect(guessFromProduct({ title: "Ugetsu (Masters of Cinema)", brand: "Eureka" }, LINES).lineId).toBe(5);
  });

  it("falls back to the raw title rather than returning nothing", () => {
    expect(guessFromProduct({ title: "Blu-ray", brand: null }, LINES).title).toBe("Blu-ray");
  });
});

describe("lookupUpcItemDb", () => {
  afterEach(() => vi.unstubAllEnvs());

  const reply = (status: number, body: unknown = {}) =>
    vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));

  it("calls the trial endpoint without a key and parses a hit", async () => {
    vi.stubEnv("UPCITEMDB_USER_KEY", "");
    const fetchImpl = reply(200, { items: [{ title: "Suspiria", brand: "Synapse" }] });
    await expect(lookupUpcItemDb("715515113013", fetchImpl)).resolves.toEqual({ title: "Suspiria", brand: "Synapse" });
    const url = fetchImpl.mock.calls[0][0] as URL;
    expect(url.toString()).toBe("https://api.upcitemdb.com/prod/trial/lookup?upc=715515113013");
  });

  it("uses the paid endpoint and key headers when a key is set", async () => {
    vi.stubEnv("UPCITEMDB_USER_KEY", "secret");
    const fetchImpl = reply(200, { items: [] });
    await expect(lookupUpcItemDb("715515113013", fetchImpl)).resolves.toBeNull();
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toContain("/prod/v1/lookup");
    expect(init?.headers).toMatchObject({ user_key: "secret", key_type: "3scale" });
  });

  it("maps 429 to a rate-limit error, 400 to not found, and other failures to errors", async () => {
    await expect(lookupUpcItemDb("1", reply(429))).rejects.toBeInstanceOf(UpcRateLimitError);
    await expect(lookupUpcItemDb("1", reply(400, { code: "INVALID_UPC" }))).resolves.toBeNull();
    await expect(lookupUpcItemDb("1", reply(503))).rejects.toThrow("503");
  });
});

describe("resolveBarcode", () => {
  const release: KnownRelease = {
    id: 7,
    title: "Seven Samurai",
    labelName: "Criterion",
    lineName: "Criterion Collection",
    spineNumber: 2,
    hasSpineNumbers: true,
    format: "BD",
    copyCount: 1,
  };
  const NOW = new Date("2026-06-01T00:00:00Z");

  function fakeStore(opts: { releases?: KnownRelease[]; cached?: CachedLookup } = {}) {
    const saved: [string, ProductHint | null][] = [];
    const store: BarcodeStore & { saved: typeof saved; upcQueries: string[][] } = {
      saved,
      upcQueries: [],
      async findReleasesByUpc(variants) {
        store.upcQueries.push(variants);
        return opts.releases ?? [];
      },
      async getCachedLookup() {
        return opts.cached ?? null;
      },
      async saveLookup(upc, hint) {
        saved.push([upc, hint]);
      },
      async lines() {
        return LINES;
      },
    };
    return store;
  }

  it("rejects input that isn't a code without touching anything", async () => {
    const remote = vi.fn();
    await expect(resolveBarcode("hello", fakeStore(), remote)).resolves.toEqual({ status: "invalid", input: "hello" });
    expect(remote).not.toHaveBeenCalled();
  });

  it("1. returns releases already saved with the code, under any spelling", async () => {
    const store = fakeStore({ releases: [release] });
    const remote = vi.fn();
    const r = await resolveBarcode("0715515113013", store, remote);
    expect(r).toEqual({ status: "known", upc: "715515113013", releases: [release] });
    expect(store.upcQueries[0]).toContain("0715515113013");
    expect(remote).not.toHaveBeenCalled();
  });

  it("2. uses a cached hit without calling UPCitemdb", async () => {
    const store = fakeStore({
      cached: { found: true, title: "Seven Samurai [Blu-ray]", brand: "Criterion Collection", fetchedAt: "2020-01-01 00:00:00" },
    });
    const remote = vi.fn();
    const r = await resolveBarcode("715515113013", store, remote, NOW);
    expect(r).toMatchObject({ status: "hint", source: "cache", guess: { title: "Seven Samurai", lineId: 1 } });
    expect(remote).not.toHaveBeenCalled();
  });

  it("2. trusts a recent cached miss, but retries a stale one", async () => {
    const remote = vi.fn().mockResolvedValue(null);
    const fresh = fakeStore({ cached: { found: false, title: null, brand: null, fetchedAt: "2026-05-20 12:00:00" } });
    await expect(resolveBarcode("715515113013", fresh, remote, NOW)).resolves.toMatchObject({
      status: "unknown",
      reason: "not-found",
    });
    expect(remote).not.toHaveBeenCalled();

    const stale = fakeStore({ cached: { found: false, title: null, brand: null, fetchedAt: "2026-01-01 12:00:00" } });
    await resolveBarcode("715515113013", stale, remote, NOW);
    expect(remote).toHaveBeenCalledOnce();
  });

  it("3. asks UPCitemdb and caches a hit", async () => {
    const store = fakeStore();
    const hint = { title: "Deep Red 4K Ultra HD", brand: "Arrow Video" };
    const r = await resolveBarcode("715515113013", store, vi.fn().mockResolvedValue(hint), NOW);
    expect(r).toMatchObject({ status: "hint", source: "upcitemdb", product: hint, guess: { format: "4K", lineId: 2 } });
    expect(store.saved).toEqual([["715515113013", hint]]);
  });

  it("3. caches a miss, then 4. falls back to manual entry", async () => {
    const store = fakeStore();
    const r = await resolveBarcode("715515113013", store, vi.fn().mockResolvedValue(null), NOW);
    expect(r).toEqual({ status: "unknown", upc: "715515113013", reason: "not-found" });
    expect(store.saved).toEqual([["715515113013", null]]);
  });

  it("doesn't cache rate limits or outages", async () => {
    const store = fakeStore();
    const limited = await resolveBarcode("715515113013", store, vi.fn().mockRejectedValue(new UpcRateLimitError()), NOW);
    expect(limited).toMatchObject({ status: "unknown", reason: "rate-limited" });

    vi.spyOn(console, "error").mockImplementation(() => {});
    const down = await resolveBarcode("715515113013", store, vi.fn().mockRejectedValue(new Error("ECONNRESET")), NOW);
    expect(down).toMatchObject({ status: "unknown", reason: "error" });
    expect(store.saved).toEqual([]);
  });
});
