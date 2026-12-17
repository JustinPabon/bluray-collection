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
  await page.getByLabel("Release title").fill("Suspiria (4K Limited)");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Suspiria (4K Limited)", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "Delete release" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Your shelf is empty.")).toBeVisible();
});
