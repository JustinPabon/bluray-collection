import { expect, test, type Page } from "@playwright/test";

test.beforeEach(({ page }) => {
  page.on("dialog", (d) => d.accept()); // confirm() prompts on delete buttons
});

/** Set SHOT_DIR to save screenshots of each view for a visual check. */
async function shot(page: Page, name: string) {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
}

async function addRelease(
  page: Page,
  r: { film: string; year: string; spine: string; own: boolean; price?: string; acquired?: string },
) {
  await page.goto("/releases/new");
  await page.getByText("Not on TMDB? Add a film manually").click();
  await page.getByLabel("Film title").fill(r.film);
  await page.getByLabel("Film year").fill(r.year);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Label / line").selectOption({ label: "Radiance Films" });
  await page.getByLabel("Spine #").fill(r.spine);
  await page.getByLabel("Release title").fill(r.film);
  if (!r.own) await page.getByLabel("I own a copy").uncheck();
  if (r.price) await page.getByLabel("Price paid").fill(r.price);
  if (r.acquired) await page.getByLabel("Acquired on").fill(r.acquired);
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page).toHaveURL(/\/releases\/\d+$/);
}

test("spine tracker, shelf view and stats reflect the collection", async ({ page }) => {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  await addRelease(page, { film: "Owned Spine Three", year: "1993", spine: "3", own: true, price: "24.50", acquired: `${thisMonth}-01` });
  await addRelease(page, { film: "Catalogued Spine One", year: "1971", spine: "1", own: false });

  // Spine tracker: #1 catalogued, #2 never entered, #3 owned.
  await page.goto("/spines");
  const radiance = page.locator("section").filter({ has: page.getByRole("heading", { name: "Radiance Films" }) });
  await expect(radiance.getByText("1 of 3 owned")).toBeVisible();
  const cell = (n: number) => radiance.getByRole("listitem").nth(n - 1).getByRole("link");
  await expect(cell(1)).toHaveAttribute("data-status", "unowned");
  await expect(cell(2)).toHaveAttribute("data-status", "missing");
  await expect(cell(3)).toHaveAttribute("data-status", "owned");
  await radiance.getByText("2 gaps up to #3").click();
  await expect(radiance.getByText("1–2")).toBeVisible();
  await shot(page, "spines");

  // A missing spine opens the add form preset to that line and number.
  await cell(2).click();
  await expect(page).toHaveURL(/\/releases\/new\?lineId=\d+&spine=2$/);
  await expect(page.getByLabel("Spine #")).toHaveValue("2");
  await expect(page.getByLabel("Label / line").locator("option:checked")).toHaveText("Radiance Films");

  // Shelf view: only owned releases, grouped by the chosen arrangement.
  await page.goto("/shelf");
  await expect(page.getByRole("heading", { name: /^Radiance Films/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Owned Spine Three/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Catalogued Spine One/ })).toHaveCount(0);
  await shot(page, "shelf");
  await page.getByRole("link", { name: "Year" }).click();
  await expect(page).toHaveURL(/sort=year/);
  await expect(page.getByRole("heading", { name: /^1990s/ })).toBeVisible();

  // Stats
  await page.goto("/stats");
  await expect(page.getByText("$24.50").first()).toBeVisible();
  const labelBars = page.getByRole("list", { name: "Copies per label" });
  await expect(labelBars.getByRole("listitem")).toHaveCount(1);
  await expect(labelBars).toContainText("Radiance Films");
  await expect(page.getByRole("img", { name: /Copies acquired per month/ })).toBeVisible();
  await shot(page, "stats");

  // Clean up so later specs start from an empty shelf.
  for (const title of ["Owned Spine Three", "Catalogued Spine One"]) {
    await page.goto(`/?q=${encodeURIComponent(title)}`);
    await page.getByRole("link", { name: new RegExp(title) }).click();
    await page.getByRole("button", { name: "Delete release" }).click();
    await expect(page).toHaveURL(/\/$/);
  }
});

test("empty states", async ({ page }) => {
  await page.goto("/stats");
  await expect(page.getByText("No copies yet, so nothing to count.")).toBeVisible();
  await page.goto("/shelf");
  await expect(page.getByText(/Nothing on the shelf yet/)).toBeVisible();
  await page.goto("/spines");
  await expect(page.getByText("No releases with spine numbers yet.", { exact: false })).toBeVisible();
});
