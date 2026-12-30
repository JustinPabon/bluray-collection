/**
 * Seeds common boutique labels and their lines. Safe to run repeatedly:
 * existing labels and lines (matched by name) are left alone, except that a website
 * known to be wrong in an earlier seed is corrected (see WRONG_SEED_WEBSITES).
 *
 * The has-spine-numbers flags are a starting point. Correct them on the
 * Labels page if a line numbers its releases differently than assumed here.
 */
import { and, eq } from "drizzle-orm";
import { db } from "./index";
import { labels, lines } from "./schema";

type SeedLabel = {
  name: string;
  country: string;
  website: string;
  lines: { name: string; spines: boolean }[];
};

const SEED: SeedLabel[] = [
  {
    name: "Criterion",
    country: "US",
    website: "https://www.criterion.com",
    lines: [
      { name: "The Criterion Collection", spines: true },
      { name: "Eclipse", spines: true },
    ],
  },
  {
    name: "Arrow Films",
    country: "UK",
    website: "https://www.arrowfilms.com",
    lines: [
      { name: "Arrow Video", spines: true },
      { name: "Arrow Academy", spines: true },
    ],
  },
  {
    name: "Vinegar Syndrome",
    country: "US",
    website: "https://vinegarsyndrome.com",
    lines: [{ name: "Vinegar Syndrome", spines: false }],
  },
  {
    name: "Shout! Factory",
    country: "US",
    website: "https://www.shoutfactory.com",
    lines: [
      { name: "Scream Factory", spines: false },
      { name: "Shout Select", spines: true },
    ],
  },
  {
    name: "Radiance Films",
    country: "UK",
    website: "https://www.radiancefilms.co.uk",
    lines: [{ name: "Radiance Films", spines: true }],
  },
  {
    name: "Eureka Entertainment",
    country: "UK",
    website: "https://eurekavideo.co.uk",
    lines: [
      { name: "Masters of Cinema", spines: true },
      { name: "Eureka Classics", spines: false },
    ],
  },
  {
    name: "Powerhouse Films",
    country: "UK",
    website: "https://www.powerhousefilms.co.uk",
    lines: [{ name: "Indicator", spines: true }],
  },
  {
    name: "Kino Lorber",
    country: "US",
    website: "https://www.kinolorber.com",
    lines: [{ name: "Kino Lorber Studio Classics", spines: false }],
  },
  {
    name: "Severin Films",
    country: "US",
    website: "https://severinfilms.com",
    lines: [{ name: "Severin Films", spines: false }],
  },
  {
    name: "88 Films",
    country: "UK",
    website: "https://88films.us",
    lines: [
      { name: "88 Films", spines: false },
      { name: "The Italian Collection", spines: true },
    ],
  },
];

/**
 * Websites an earlier version of this seed got wrong. A label still carrying one of these is
 * updated to the current SEED value; any website the user set themselves is left alone.
 */
const WRONG_SEED_WEBSITES = new Set(["https://radiancefilms.com", "https://88films.co.uk"]);

async function main() {
  let addedLabels = 0;
  let addedLines = 0;
  let fixedWebsites = 0;

  for (const l of SEED) {
    let label = (
      await db.select().from(labels).where(eq(labels.name, l.name)).limit(1)
    )[0];
    if (!label) {
      [label] = await db
        .insert(labels)
        .values({ name: l.name, country: l.country, website: l.website })
        .returning();
      addedLabels++;
    } else if (label.website && label.website !== l.website && WRONG_SEED_WEBSITES.has(label.website)) {
      [label] = await db
        .update(labels)
        .set({ website: l.website })
        .where(eq(labels.id, label.id))
        .returning();
      fixedWebsites++;
    }

    for (const line of l.lines) {
      const existing = await db
        .select({ id: lines.id })
        .from(lines)
        .where(and(eq(lines.labelId, label.id), eq(lines.name, line.name)))
        .limit(1);
      if (existing.length === 0) {
        await db.insert(lines).values({
          labelId: label.id,
          name: line.name,
          hasSpineNumbers: line.spines,
        });
        addedLines++;
      }
    }
  }

  console.log(
    `Seed complete: ${addedLabels} labels, ${addedLines} lines added; ${fixedWebsites} label websites corrected.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
