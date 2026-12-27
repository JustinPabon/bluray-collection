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
  r: { film: string; year: string; spine: string; own: boolean; price?: string; acquired?: string; tags?: string },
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
  if (r.tags) await page.getByLabel("Tags (comma-separated)").fill(r.tags);
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page).toHaveURL(/\/releases\/\d+$/);
}

test("spine tracker, shelf view and stats reflect the collection", async ({ page }) => {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  await addRelease(page, { film: "Owned Spine Three", year: "1993", spine: "3", own: true, price: "24.50", acquired: `${thisMonth}-01` });
  await addRelease(page, { film: "Catalogued Spine One", year: "1971", spine: "1", own: false });

  // Spine tracker: #1 catalogued, #2 never entered, #3 owned. By default only entered spines are listed.
  await page.goto("/spines");
  const radiance = page.locator("section").filter({ has: page.getByRole("heading", { name: "Radiance Films" }) });
  const cell = (n: number) => radiance.locator(`[data-spine="${n}"]`);
  await expect(radiance.getByText("1 owned of 2 entered")).toBeVisible();
  await expect(cell(1)).toHaveAttribute("data-status", "unowned");
  await expect(cell(2)).toHaveCount(0);
  await expect(cell(3)).toHaveAttribute("data-status", "owned");
  await radiance.getByText("2 gaps up to #3").click();
  await expect(radiance.getByText("1–2")).toBeVisible();
  await shot(page, "spines");

  // "Every number" shows the full run, gaps included.
  await page.getByRole("link", { name: "Every number" }).click();
  await expect(page).toHaveURL(/\/spines\?view=all$/);
  await expect(radiance.getByText("1 of 3 owned")).toBeVisible();
  await expect(cell(2)).toHaveAttribute("data-status", "missing");
  await shot(page, "spines-all");

  // A missing spine opens the add form preset to that line and number.
  await cell(2).click();
  await expect(page).toHaveURL(/\/releases\/new\?lineId=\d+&spine=2$/);
  await expect(page.getByRole("textbox", { name: "Spine #" })).toHaveValue("2");
  await expect(page.getByRole("combobox", { name: "Label / line" }).locator("option:checked")).toHaveText("Radiance Films");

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

test("tags already in use are offered as suggestions", async ({ page }) => {
  await addRelease(page, { film: "Tagged Film", year: "1980", spine: "7", own: true, tags: "Giallo, rewatch" });

  // On the detail page, open "Add a copy": both tags are offered.
  await page.getByText("Add a copy").click();
  const tagsInput = page.getByRole("textbox", { name: "Tags (comma-separated)" });
  await expect(page.getByRole("button", { name: "Add tag giallo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add tag rewatch" })).toBeVisible();

  // Clicking one adds it and stops offering it; typing filters the rest.
  await page.getByRole("button", { name: "Add tag giallo" }).click();
  await expect(tagsInput).toHaveValue("giallo, ");
  await expect(page.getByRole("button", { name: "Add tag giallo" })).toHaveCount(0);
  await tagsInput.pressSequentially("xyz");
  await expect(page.getByRole("button", { name: "Add tag rewatch" })).toHaveCount(0);
  await tagsInput.fill("giallo, re");
  await page.getByRole("button", { name: "Add tag rewatch" }).click();
  await expect(tagsInput).toHaveValue("giallo, rewatch, ");
  await page.getByRole("button", { name: "Add copy" }).click();
  await expect(page.getByRole("heading", { name: "My copies (2)" })).toBeVisible();
  // React resets the form after a successful add; the suggestions follow.
  await expect(tagsInput).toHaveValue("");
  await expect(page.getByRole("button", { name: "Add tag giallo" })).toBeVisible();

  await page.getByRole("button", { name: "Delete release" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("the add form starts fresh after a scan prefill, a save or Cancel", async ({ page }) => {
  const title = page.getByRole("textbox", { name: "Release title" });
  const addRelease = page.getByRole("link", { name: /Add\s+release/ });

  // Prefilled from a scan, then the header link (client-side, same page, new search params).
  await page.goto("/releases/new?upc=012345678905&title=Scanned%20Title");
  await expect(title).toHaveValue("Scanned Title");
  await addRelease.click();
  await expect(page).toHaveURL(/\/releases\/new$/);
  await expect(title).toHaveValue("");

  // Cancel, then come back.
  await title.fill("Abandoned draft");
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/$/);
  await addRelease.click();
  await expect(title).toHaveValue("");

  // Save, then add another without a page reload.
  await page.getByText("Not on TMDB? Add a film manually").click();
  await page.getByRole("textbox", { name: "Film title" }).fill("Fresh Form Film");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("combobox", { name: "Label / line" }).selectOption({ label: "Radiance Films" });
  await title.fill("Fresh Form Film");
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page.getByRole("heading", { name: "Fresh Form Film", level: 1 })).toBeVisible();
  await addRelease.click();
  await expect(page).toHaveURL(/\/releases\/new$/);
  await expect(title).toHaveValue("");
  await expect(page.getByText("Added manually")).toHaveCount(0);

  // The scan page starts a new scan when you come back to it.
  await page.goto("/scan");
  await page.getByRole("textbox", { name: "Barcode" }).fill("123");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByText("A UPC/EAN is 8 to 14 digits.")).toBeVisible();
  await page.getByRole("link", { name: "Collection" }).click();
  await page.getByRole("link", { name: "Scan" }).click();
  await expect(page.getByRole("textbox", { name: "Barcode" })).toHaveValue("");
  await expect(page.getByText("A UPC/EAN is 8 to 14 digits.")).toHaveCount(0);

  // Clean up.
  await page.goto("/?q=Fresh%20Form%20Film");
  await page.getByRole("link", { name: /Fresh Form Film/ }).click();
  await page.getByRole("button", { name: "Delete release" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("empty states", async ({ page }) => {
  await page.goto("/stats");
  await expect(page.getByText("No copies yet, so nothing to count.")).toBeVisible();
  await page.goto("/shelf");
  await expect(page.getByText(/Nothing on the shelf yet/)).toBeVisible();
  await page.goto("/spines");
  await expect(page.getByText("No releases with spine numbers yet.", { exact: false })).toBeVisible();
});
