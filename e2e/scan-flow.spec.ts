import { expect, test } from "@playwright/test";

// Headless Chromium has no camera, so these drive the "type the barcode" path, which runs the
// same lookup. The e2e server sets UPCITEMDB_DISABLED, so every new code reads as unknown.

const UPC = "036000291452";
const OTHER_UPC = "4006381333931";

test.beforeEach(({ page }) => {
  page.on("dialog", (d) => d.accept());
});

test("attach a scanned barcode to a release added by hand, then re-scan it", async ({ page }) => {
  // A release with no barcode
  await page.goto("/releases/new");
  await page.getByText("Not on TMDB? Add a film manually").click();
  await page.getByLabel("Film title").fill("Ugetsu");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Label / line").selectOption({ label: "Masters of Cinema" });
  await page.getByLabel("Release title").fill("Ugetsu");
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page.getByRole("heading", { name: "Ugetsu", level: 1 })).toBeVisible();

  // Unknown code → attach it to that release
  await page.goto("/scan");
  await page.getByLabel("Barcode").fill(UPC);
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByText("UPCitemdb doesn't know this barcode")).toBeVisible();
  await page.getByLabel("Search releases without a barcode").fill("uget");
  await page.getByRole("button", { name: "Use this one" }).click();
  await expect(page.getByRole("heading", { name: "Ugetsu", level: 1 })).toBeVisible();
  await expect(page.getByText(UPC)).toBeVisible();

  // Same code again, typed as an EAN-13 → found locally
  await page.goto("/scan");
  await page.getByLabel("Barcode").fill("0" + UPC);
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByRole("heading", { name: "Already in Shelf" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Ugetsu/ })).toBeVisible();
  await page.getByRole("button", { name: "Scan another" }).click();
  await expect(page.getByLabel("Barcode")).toHaveValue("");

  // Clean up for other tests
  await page.goto("/");
  await page.getByRole("link", { name: /Ugetsu/ }).click();
  await page.getByRole("button", { name: "Delete release" }).click();
  await expect(page.getByText("Your shelf is empty.")).toBeVisible();
});

test("an unknown barcode prefills the new-release form; a typo is caught", async ({ page }) => {
  await page.goto("/scan");
  await page.getByLabel("Barcode").fill("036000291453");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByText("fails its check digit")).toBeVisible();

  await page.getByLabel("Barcode").fill(OTHER_UPC);
  await page.getByRole("button", { name: "Look up" }).click();
  await page.getByRole("link", { name: "Add as a new release" }).click();
  await expect(page).toHaveURL(/\/releases\/new\?upc=4006381333931/);
  await expect(page.getByLabel("UPC / EAN")).toHaveValue(OTHER_UPC);
  await expect(page.getByText(`From scan ${OTHER_UPC}`)).toBeVisible();
});

test("PWA manifest and icons are served", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ short_name: "Shelf", display: "standalone" });
  for (const icon of manifest.icons as { src: string }[]) {
    const res = await request.get(icon.src);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  }
});
