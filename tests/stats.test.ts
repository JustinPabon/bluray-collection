import { describe, expect, it } from "vitest";
import { niceCeil } from "@/components/charts";
import { fillMonths, formatMoney, MAX_MONTHS, MIN_MONTHS, monthLabel, toMonth } from "@/lib/stats";

describe("fillMonths", () => {
  it("returns MIN_MONTHS of zeros ending at the current month when there is no data", () => {
    const months = fillMonths([], "2026-12");
    expect(months).toHaveLength(MIN_MONTHS);
    expect(months[0]).toEqual({ month: "2026-01", copies: 0, spent: 0 });
    expect(months.at(-1)!.month).toBe("2026-12");
  });

  it("fills the gaps between data months and crosses year boundaries", () => {
    const months = fillMonths(
      [
        { month: "2025-11", copies: 2, spent: 50 },
        { month: "2026-02", copies: 1, spent: 30 },
      ],
      "2026-03",
    );
    expect(months).toHaveLength(MIN_MONTHS);
    expect(months.map((m) => m.month).slice(-5)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02", "2026-03"]);
    expect(months.find((m) => m.month === "2025-12")).toEqual({ month: "2025-12", copies: 0, spent: 0 });
    expect(months.find((m) => m.month === "2025-11")?.copies).toBe(2);
  });

  it("widens to reach the first acquisition, up to MAX_MONTHS", () => {
    expect(fillMonths([{ month: "2025-06", copies: 1, spent: 0 }], "2026-12")).toHaveLength(19);
    const capped = fillMonths([{ month: "2019-01", copies: 1, spent: 0 }], "2026-12");
    expect(capped).toHaveLength(MAX_MONTHS);
    expect(capped[0].month).toBe("2025-01");
  });

  it("extends past the current month when there are future-dated rows", () => {
    expect(fillMonths([{ month: "2027-02", copies: 1, spent: 0 }], "2026-12").at(-1)!.month).toBe("2027-02");
  });

  it("drops malformed months", () => {
    expect(fillMonths([{ month: "garbage", copies: 9, spent: 0 }], "2026-12").every((m) => m.copies === 0)).toBe(true);
  });
});

describe("formatting", () => {
  it("formats months and money", () => {
    expect(toMonth(new Date(2026, 0, 31))).toBe("2026-01");
    expect(monthLabel("2026-03")).toBe("Mar 2026");
    expect(monthLabel("2026-03", true)).toBe("Mar");
    expect(formatMoney(1234.5)).toBe("$1,234.50");
  });

  it.each([
    [0, 1],
    [1, 1],
    [3, 5],
    [7, 10],
    [12, 20],
    [51, 100],
  ])("niceCeil(%d) → %d", (n, expected) => {
    expect(niceCeil(n)).toBe(expected);
  });
});
