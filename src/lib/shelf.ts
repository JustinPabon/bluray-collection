/** Grouping and ordering for the Shelf view. Pure, so it is unit-tested directly. */

export const SHELF_SORTS = ["label", "director", "year"] as const;
export type ShelfSort = (typeof SHELF_SORTS)[number];

export function parseShelfSort(raw: string | string[] | undefined): ShelfSort {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return SHELF_SORTS.find((s) => s === v) ?? "label";
}

/** The fields arrangeShelf needs; ReleaseListItem satisfies it. */
export type ShelfItem = {
  release: { id: number; title: string; spineNumber: number | null };
  labelName: string;
  lineName: string;
  hasSpineNumbers: boolean;
  films: { year: number | null; directors: string[] }[];
};

export type ShelfGroup<T> = { heading: string; items: T[] };

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const byTitle = (a: ShelfItem, b: ShelfItem) => collator.compare(a.release.title, b.release.title);

/** Earliest film year on the release (a box set shelves by its oldest film). */
export function releaseYear(item: ShelfItem): number | null {
  const years = item.films.map((f) => f.year).filter((y): y is number => y != null);
  return years.length ? Math.min(...years) : null;
}

/** The first credited director of the first film that has one (films added by hand have none). */
export function primaryDirector(item: ShelfItem): string | null {
  return item.films.find((f) => f.directors.length > 0)?.directors[0] ?? null;
}

/**
 * Splits items into headed groups, in shelving order:
 * - label: by label then line, ordered by spine (unnumbered releases last), then title.
 * - director: by primary director A–Z, then year and title. Releases with no director come last.
 * - year: by decade, then year and title. Releases with no year come last.
 */
export function arrangeShelf<T extends ShelfItem>(items: T[], sort: ShelfSort): ShelfGroup<T>[] {
  // keys: compared in turn to order the groups; unknown: the "no director/year" group, always last.
  type Group = { keys: (string | number)[]; unknown: boolean; heading: string; items: T[] };
  const groups = new Map<string, Group>();
  const add = (id: string, g: Omit<Group, "items">, item: T) => {
    const group = groups.get(id) ?? { ...g, items: [] };
    group.items.push(item);
    groups.set(id, group);
  };

  for (const item of items) {
    if (sort === "label") {
      const heading = item.labelName === item.lineName ? item.lineName : `${item.labelName} · ${item.lineName}`;
      add(JSON.stringify([item.labelName, item.lineName]), { keys: [item.labelName, item.lineName], unknown: false, heading }, item);
    } else if (sort === "director") {
      const d = primaryDirector(item);
      add(d ?? "", { keys: [d ?? ""], unknown: d == null, heading: d ?? "Unknown director" }, item);
    } else {
      const y = releaseYear(item);
      const decade = y == null ? null : Math.floor(y / 10) * 10;
      add(String(decade), { keys: [decade ?? 0], unknown: decade == null, heading: decade == null ? "Unknown year" : `${decade}s` }, item);
    }
  }

  const compareGroups = (a: Group, b: Group): number => {
    if (a.unknown !== b.unknown) return a.unknown ? 1 : -1;
    for (let i = 0; i < a.keys.length; i++) {
      const x = a.keys[i];
      const y = b.keys[i];
      const c = typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y));
      if (c !== 0) return c;
    }
    return 0;
  };

  const within = (a: T, b: T): number => {
    if (sort === "label") {
      const sa = a.hasSpineNumbers ? a.release.spineNumber : null;
      const sb = b.hasSpineNumbers ? b.release.spineNumber : null;
      if (sa != null && sb != null && sa !== sb) return sa - sb;
      if ((sa == null) !== (sb == null)) return sa == null ? 1 : -1;
      return byTitle(a, b);
    }
    const ya = releaseYear(a) ?? Infinity;
    const yb = releaseYear(b) ?? Infinity;
    return ya !== yb ? ya - yb : byTitle(a, b);
  };

  return [...groups.values()]
    .sort(compareGroups)
    .map((g) => ({ heading: g.heading, items: g.items.sort(within) }));
}
