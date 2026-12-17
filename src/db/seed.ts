/**
 * Seeds common boutique labels and their lines. Safe to run repeatedly:
 * existing labels and lines (matched by name) are left alone.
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
    website: "https://radiancefilms.com",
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
    website: "https://88films.co.uk",
    lines: [{ name: "The Italian Collection", spines: true }],
  },
];

async function main() {
  let addedLabels = 0;
  let addedLines = 0;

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

  console.log(`Seed complete: ${addedLabels} labels, ${addedLines} lines added.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
