import { expect, test } from "@playwright/test";

test.beforeEach(({ page }) => {
  page.on("dialog", (d) => d.accept()); // confirm() prompts on delete buttons
});

test("validation errors keep what was typed", async ({ page }) => {
  await page.goto("/releases/new");
  await page.getByLabel("Release title").fill("Half-filled form");
  await page.getByRole("button", { name: "Add release" }).click();

  await expect(page.getByText("Add at least one film")).toBeVisible();
  await expect(page.getByText("Choose a line")).toBeVisible();
  await expect(page.getByLabel("Release title")).toHaveValue("Half-filled form");
});

test("label websites are links that open in a new tab", async ({ page }) => {
  await page.goto("/labels");
  const link = page.getByRole("link", { name: "criterion.com" });
  await expect(link).toHaveAttribute("href", "https://www.criterion.com");
  await expect(link).toHaveAttribute("target", "_blank");
});

test("the footer credits TMDB with its notice and logo", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await expect(footer).toContainText("This product uses the TMDB API but is not endorsed or certified by TMDB.");
  const logo = footer.getByRole("img", { name: "TMDB" });
  await expect(logo).toBeVisible();
  // A broken image still counts as visible, so check that the file loaded.
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("add a release with a copy, find it, then delete it", async ({ page }) => {
  await page.goto("/releases/new");

  await page.getByText("Not on TMDB? Add a film manually").click();
  await page.getByLabel("Film title").fill("Suspiria");
  await page.getByLabel("Film year").fill("1977");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Added manually")).toBeVisible();

  await page.getByLabel("Label / line").selectOption({ label: "Arrow Video" });
  await page.getByLabel("Spine #").fill("101");
  await page.getByLabel("Release title").fill("Suspiria");
  await page.getByLabel("Format").selectOption("4K");
  await page.getByLabel("Edition").selectOption("limited");
  await page.getByLabel("Limited to (qty)").fill("6000");
  await page.getByLabel("Price paid").fill("39.99");
  await page.getByLabel("Tags (comma-separated)").fill("Giallo, horror");
  await page.getByLabel("Has slipcover").check();
  await page.getByRole("button", { name: "Add release" }).click();

  // Detail page
  await expect(page).toHaveURL(/\/releases\/\d+$/);
  await expect(page.getByRole("heading", { name: "Suspiria", level: 1 })).toBeVisible();
  await expect(page.getByText("#101")).toBeVisible();
  await expect(page.getByText("limited · 6,000 units")).toBeVisible();
  await expect(page.getByText("$39.99")).toBeVisible();
  await expect(page.getByRole("link", { name: "#giallo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "My copies (1)" })).toBeVisible();

  // Add a second copy and a feature from the detail page
  await page.getByText("Add a copy").click();
  await page.getByLabel("Store").fill("Convention");
  await page.getByRole("button", { name: "Add copy" }).click();
  await expect(page.getByRole("heading", { name: "My copies (2)" })).toBeVisible();

  // Edit the first copy in place
  await page.getByRole("button", { name: "Edit this copy" }).first().click();
  const editForm = page.locator("form").filter({ has: page.getByRole("button", { name: "Save copy" }) });
  await expect(editForm.getByLabel("Price paid")).toHaveValue("39.99");
  await editForm.getByLabel("Price paid").fill("29.99");
  await editForm.getByLabel("Tags (comma-separated)").fill("giallo, rewatch");
  await editForm.getByLabel("Has slipcover").uncheck();
  await editForm.getByRole("button", { name: "Save copy" }).click();
  await expect(editForm).toHaveCount(0);
  await expect(page.getByText("$29.99")).toBeVisible();
  await expect(page.getByRole("link", { name: "#rewatch" })).toBeVisible();
  await expect(page.getByRole("link", { name: "#horror" })).toHaveCount(0);
  await expect(page.getByText("slipcover", { exact: true })).toHaveCount(0);

  await page.getByLabel("Description").fill("Audio commentary by a film historian");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Audio commentary by a film historian")).toBeVisible();

  // Collection + filters
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Suspiria/ })).toBeVisible();
  await expect(page.getByText("2 copies")).toBeVisible();
  await page.goto("/?tag=giallo");
  await expect(page.getByRole("link", { name: /Suspiria/ })).toBeVisible();
  await page.goto("/?q=nonexistent-title");
  await expect(page.getByText("Nothing matches these filters.")).toBeVisible();

  // Edit, then delete
  await page.goto("/");
  await page.getByRole("link", { name: /Suspiria/ }).click();
  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Release title").fill("Discarded title");
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/releases\/\d+$/);
  await expect(page.getByRole("heading", { name: "Suspiria", level: 1 })).toBeVisible();

  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Release title").fill("Suspiria (4K Limited)");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Suspiria (4K Limited)", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "Delete release" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Your shelf is empty.")).toBeVisible();
});
