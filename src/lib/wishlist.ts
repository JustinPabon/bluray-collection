/** Wishlist priorities, 1 = most wanted. Stored as the number, so the list sorts by it. */
export const PRIORITIES = [
  { value: 1, text: "Must have" },
  { value: 2, text: "High" },
  { value: 3, text: "Medium" },
  { value: 4, text: "Low" },
  { value: 5, text: "Someday" },
] as const;

export const DEFAULT_PRIORITY = 3;

export function priorityText(value: number): string {
  return PRIORITIES.find((p) => p.value === value)?.text ?? `Priority ${value}`;
}

type Edition = {
  labelName: string;
  lineName: string;
  hasSpineNumbers: boolean;
  spineNumber: number | null;
  format: string;
  editionType: string;
};

/** One-line description of an edition, e.g. "Arrow Films · Arrow Video #101 · 4K · limited". */
export function editionText(e: Edition): string {
  const line = e.labelName === e.lineName ? e.lineName : `${e.labelName} · ${e.lineName}`;
  const spine = e.hasSpineNumbers && e.spineNumber != null ? ` #${e.spineNumber}` : "";
  return [line + spine, e.format, e.editionType === "standard" ? null : e.editionType].filter(Boolean).join(" · ");
}
