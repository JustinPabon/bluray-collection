import { expect, test, type Page } from "@playwright/test";

// Pages stay mounted but hidden after a client-side navigation, so prefer getByRole (which skips hidden
// elements) and filter label lookups by visibility.

test.beforeEach(({ page }) => {
  page.on("dialog", (d) => d.accept()); // confirm() prompts on delete buttons
});

/** Set SHOT_DIR to save screenshots of each view for a visual check. */
async function shot(page: Page, name: string) {
  if (!process.env.SHOT_DIR) return;
  const desktop = page.viewportSize()!;
  await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
  await page.setViewportSize({ width: 375, height: 720 });
  await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}-phone.png`, fullPage: true });
  await page.setViewportSize(desktop);
}

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true });

async function pickFilm(page: Page, title: string, year: string) {
  await page.getByText("Not on TMDB? Add a film manually").filter({ visible: true }).click();
  await field(page, "Film title").fill(title);
  await field(page, "Film year").fill(year);
  await page.getByRole("button", { name: "Add", exact: true }).click();
}

async function addRelease(page: Page, r: { film: string; year: string; spine: string; own: boolean }) {
  await page.goto("/releases/new");
  await pickFilm(page, r.film, r.year);
  await field(page, "Label / line").selectOption({ label: "Radiance Films" });
  await field(page, "Spine #").fill(r.spine);
  await field(page, "Release title").fill(r.film);
  if (!r.own) await page.getByLabel("I own a copy").uncheck();
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page).toHaveURL(/\/releases\/\d+$/);
}

async function deleteRelease(page: Page, title: string) {
  await page.goto(`/?q=${encodeURIComponent(title)}`);
  await page.getByRole("link", { name: new RegExp(title) }).click();
  await page.getByRole("button", { name: "Delete release" }).click();
  await expect(page).toHaveURL(/\/$/);
}

const wishRow = (page: Page, title: string) =>
  page.getByRole("list", { name: "Wishlist" }).getByRole("listitem").filter({ hasText: title });

test("wish for a release, edit the wish, then mark it acquired", async ({ page }) => {
  await addRelease(page, { film: "Wished Release", year: "1968", spine: "11", own: false });
  await page.getByText("Wish for this edition").click();
  await field(page, "Target price").fill("lots");
  await page.getByRole("button", { name: "Add to wishlist" }).click();
  await expect(page.getByText("Must be a number")).toBeVisible();
  await field(page, "Target price").fill("19.99");
  await field(page, "Priority").selectOption({ label: "Must have" });
  await page.getByRole("button", { name: "Add to wishlist" }).click();
  await expect(page.getByText("target $19.99")).toBeVisible();

  // It shows as wishlisted in the spine tracker and the collection.
  await page.goto("/spines");
  await expect(page.locator('[data-spine="11"]')).toHaveAttribute("data-status", "wishlisted");
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Wished Release/ })).toContainText("★ wishlist");

  await page.goto("/wishlist");
  const row = wishRow(page, "Wished Release");
  await expect(row).toContainText("Must have");
  await row.getByRole("button", { name: "Edit wish" }).click();
  await field(page, "Target price").fill("15");
  await page.getByRole("button", { name: "Save wish" }).click();
  await expect(row).toContainText("target $15.00");
  await shot(page, "wishlist");

  await row.getByRole("button", { name: "Mark acquired" }).click();
  await expect(field(page, "Acquired on")).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
  await field(page, "Price paid").fill("14.50");
  await shot(page, "wishlist-acquire");
  await page.getByRole("button", { name: "Add to collection" }).click();
  await expect(page).toHaveURL(/\/releases\/\d+$/);
  await expect(page.getByRole("heading", { name: "My copies (1)" })).toBeVisible();
  await expect(page.getByText("$14.50").filter({ visible: true })).toBeVisible();
  await page.goto("/wishlist");
  await expect(page.getByText("Your wishlist is empty.")).toBeVisible();

  await deleteRelease(page, "Wished Release");
});

test("wish for any edition of a film, then add the edition that fulfils it", async ({ page }) => {
  const wish = async () => {
    await page.goto("/wishlist");
    await page.getByText("Wish for a film, any edition").click();
    await pickFilm(page, "Wished Film", "1975");
    await page.getByRole("button", { name: "Add to wishlist" }).click();
  };
  await wish();
  await expect(page.getByText("Added 1 film.")).toBeVisible();
  await expect(wishRow(page, "Wished Film")).toContainText("Any edition");
  await wish();
  await expect(page.getByText("Already on your wishlist.")).toBeVisible();

  // No edition in the catalog yet: the add form opens with the film picked, and saving it clears the wish.
  await page.goto("/wishlist");
  await wishRow(page, "Wished Film").getByRole("button", { name: "Mark acquired" }).click();
  await page.getByRole("link", { name: "Add the edition you got" }).click();
  await expect(page.getByText("Adding the edition you got of")).toBeVisible();
  await expect(field(page, "Release title")).toHaveValue("Wished Film");
  await field(page, "Label / line").selectOption({ label: "Radiance Films" });
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page.getByRole("heading", { name: "My copies (1)" })).toBeVisible();
  await page.goto("/wishlist");
  await expect(page.getByText("Your wishlist is empty.")).toBeVisible();

  // Wished for again, the edition now in the catalog can be chosen, and owning it is pointed out.
  await wish();
  const row = wishRow(page, "Wished Film");
  await expect(row).toContainText("you own a copy");
  await row.getByRole("button", { name: "Mark acquired" }).click();
  await field(page, "Which edition?").selectOption("");
  await page.getByRole("button", { name: "Add to collection" }).click();
  await expect(page.getByText("Choose the edition you got")).toBeVisible();
  await field(page, "Which edition?").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Add to collection" }).click();
  await expect(page.getByRole("heading", { name: "My copies (2)" })).toBeVisible();

  await deleteRelease(page, "Wished Film");
});

test("log watches and find owned films never watched", async ({ page }) => {
  await addRelease(page, { film: "Watched Film", year: "1982", spine: "21", own: true });
  await addRelease(page, { film: "Unowned Film", year: "1983", spine: "22", own: false });

  await page.goto("/watches?view=unwatched");
  const unwatched = page.getByRole("list", { name: "Never watched" });
  await expect(unwatched.getByRole("listitem")).toHaveCount(1);
  await expect(unwatched).toContainText("Watched Film");
  await shot(page, "unwatched");
  await unwatched.getByRole("button", { name: "Log a watch" }).click();
  await expect(field(page, "Watched on")).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
  await expect(field(page, "Watched from").locator("option:checked")).toContainText("Radiance Films");
  await field(page, "Watched on").fill("2026-02-14");
  await field(page, "Rating").selectOption("9");
  await page.getByRole("button", { name: "Save watch" }).click();
  await expect(page.getByText("You've watched every film you own.")).toBeVisible();

  // The log: edit the entry, and add a rewatch by picking the film.
  await page.getByRole("link", { name: "Watched", exact: true }).click();
  const log = page.getByRole("list", { name: "Watches" });
  await expect(log).toContainText("2026-02-14");
  await expect(log).toContainText("★★★★½");
  await log.getByRole("button", { name: "Edit watch" }).click();
  await field(page, "Rating").selectOption("6");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(log.getByRole("img", { name: "Rated 3 out of 5" })).toHaveText("★★★");
  await page.getByRole("button", { name: "Log a watch" }).click();
  await page.getByRole("button", { name: "Save watch" }).click();
  await expect(page.getByText("Choose a film")).toBeVisible();
  await field(page, "Film").selectOption({ label: "Watched Film (1982)" });
  await expect(field(page, "Watched from").locator("option:checked")).toContainText("Radiance Films");
  await field(page, "Watched on").fill("2026-03-01");
  await page.getByRole("button", { name: "Save watch" }).click();
  await expect(log.getByRole("listitem")).toHaveCount(2);
  await expect(log.getByRole("listitem").first()).toContainText("2026-03-01");
  await shot(page, "watches");

  // Removing the copy keeps the history.
  await log.getByRole("link", { name: "Watched Film" }).first().click();
  await expect(page.getByRole("heading", { name: "Watches (2)" })).toBeVisible();
  await shot(page, "release-watches");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("heading", { name: "My copies (0)" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Watches (2)" })).toBeVisible();
  await page.getByRole("button", { name: "Remove watch" }).first().click();
  await expect(page.getByRole("heading", { name: "Watches (1)" })).toBeVisible();

  await deleteRelease(page, "Watched Film");
  await deleteRelease(page, "Unowned Film");
});

test("wish for a specific edition while adding it", async ({ page }) => {
  await page.goto("/wishlist");
  await page.getByRole("link", { name: "Wish for a specific edition" }).click();
  await expect(page.getByRole("checkbox", { name: "I own a copy" })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Add to wishlist" })).toBeChecked();
  await pickFilm(page, "Direct Wish", "1971");
  await field(page, "Label / line").selectOption({ label: "88 Films" });
  await field(page, "Release title").fill("Direct Wish");
  await field(page, "Target price").fill("oops");
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page.getByText("Must be a number")).toBeVisible();
  await field(page, "Target price").fill("79.99");
  await shot(page, "add-to-wishlist");
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page).toHaveURL(/\/releases\/\d+$/);
  await expect(page.getByRole("heading", { name: "My copies (0)" })).toBeVisible();
  await page.goto("/wishlist");
  await expect(wishRow(page, "Direct Wish")).toContainText("88 Films · BD");
  await expect(wishRow(page, "Direct Wish")).toContainText("target $79.99");
  await deleteRelease(page, "Direct Wish");
});

test("choose the edition for an any-edition wish, new or already in the catalog", async ({ page }) => {
  const wish = async () => {
    await page.goto("/wishlist");
    await page.getByText("Wish for a film, any edition").click();
    await pickFilm(page, "Narrowed Film", "1999");
    await field(page, "Target price").fill("27.99");
    await field(page, "Notes").fill("Pre-order");
    await page.getByRole("button", { name: "Add to wishlist" }).click();
    await expect(wishRow(page, "Any edition")).toHaveCount(1);
  };
  const rows = page.getByRole("list", { name: "Wishlist" }).getByRole("listitem");

  // Not in the catalog: the add form carries the wish over and replaces it.
  await wish();
  await wishRow(page, "Any edition").getByRole("link", { name: "Choose edition" }).click();
  await expect(page.getByText("Adding the edition you want of")).toBeVisible();
  await expect(field(page, "Target price")).toHaveValue("27.99");
  await expect(field(page, "Notes")).toHaveValue("Pre-order");
  await field(page, "Label / line").selectOption({ label: "88 Films" });
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page).toHaveURL(/\/releases\/\d+$/);
  await page.goto("/wishlist");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("88 Films · BD");
  await expect(rows).toContainText("Pre-order");

  // In the catalog: pick it in place. A second wish for the same edition is refused.
  await wish();
  const any = wishRow(page, "Any edition");
  await any.getByRole("button", { name: "Choose edition" }).click();
  await page.getByRole("button", { name: "Wish for this one" }).click();
  await expect(page.getByText("That edition is already on your wishlist")).toBeVisible();
  await shot(page, "choose-edition");
  await rows.filter({ hasNotText: "Any edition" }).getByRole("button", { name: "Remove wish" }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: "Wish for this one" }).click();
  await expect(rows).toContainText("88 Films · BD");
  await expect(rows).toContainText("target $27.99");
  await deleteRelease(page, "Narrowed Film");
});

test("a failed save as owned doesn't lose the wish's own values", async ({ page }) => {
  await page.goto("/wishlist");
  await page.getByText("Wish for a film, any edition").click();
  await pickFilm(page, "Kept Wish", "1985");
  await field(page, "Priority").selectOption({ label: "Must have" });
  await field(page, "Target price").fill("27.99");
  await field(page, "Notes").fill("Pre-order");
  await page.getByRole("button", { name: "Add to wishlist" }).click();
  await wishRow(page, "Kept Wish").getByRole("button", { name: "Mark acquired" }).click();
  await page.getByRole("link", { name: "Add the edition you got" }).click();
  // The wishlist has a Notes field too, so wait for the add form before typing.
  await expect(page.getByText("Adding the edition you got of")).toBeVisible();
  await field(page, "Notes").fill("A note about the copy");
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page.getByText("Choose a line")).toBeVisible();

  await page.getByRole("checkbox", { name: "I own a copy" }).uncheck();
  await page.getByRole("checkbox", { name: "Add to wishlist" }).check();
  await expect(field(page, "Priority").locator("option:checked")).toHaveText("Must have");
  await expect(field(page, "Target price")).toHaveValue("27.99");
  await expect(field(page, "Notes")).toHaveValue("Pre-order");

  await page.goto("/wishlist");
  await wishRow(page, "Kept Wish").getByRole("button", { name: "Remove wish" }).click();
  await expect(wishRow(page, "Kept Wish")).toHaveCount(0);
});

/** Submits and waits for the server's answer, for when a repeat failure looks the same as the first. */
async function submit(page: Page, button: string) {
  const answered = page.waitForResponse((r) => r.request().method() === "POST");
  await page.getByRole("button", { name: button }).click();
  await (await answered).finished();
  await expect(page.getByRole("button", { name: button })).toBeEnabled();
}

test("failing the same way twice keeps the chosen film and line", async ({ page }) => {
  // A second film, so the watch form has a film select.
  await addRelease(page, { film: "Another Film", year: "1991", spine: "41", own: false });

  await page.goto("/watches");
  await page.getByRole("button", { name: "Log a watch" }).click();
  await expect(field(page, "Watched on")).toBeVisible();

  await page.goto("/releases/new");
  await pickFilm(page, "Twice Failed", "1990");
  await field(page, "Label / line").selectOption({ label: "88 Films" });
  await field(page, "Release title").fill("Twice Failed");
  await field(page, "Price paid").fill("oops");
  await submit(page, "Add release");
  await submit(page, "Add release");
  await expect.soft(field(page, "Label / line").locator("option:checked")).toHaveText("88 Films");
  await field(page, "Label / line").selectOption({ label: "88 Films" });
  await field(page, "Price paid").fill("20");
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page).toHaveURL(/\/releases\/\d+$/);

  await page.goto("/watches");
  await page.getByRole("button", { name: "Log a watch" }).click();
  await field(page, "Film").selectOption({ label: "Twice Failed (1990)" });
  await field(page, "Watched on").fill("");
  await submit(page, "Save watch");
  await submit(page, "Save watch");
  await expect(field(page, "Film").locator("option:checked")).toHaveText("Twice Failed (1990)");
  await field(page, "Watched on").fill("2026-04-01");
  await page.getByRole("button", { name: "Save watch" }).click();
  const entry = page.getByRole("list", { name: "Watches" }).getByRole("listitem").filter({ hasText: "2026-04-01" });
  await entry.getByRole("button", { name: "Remove watch" }).click();
  await deleteRelease(page, "Twice Failed");
  await deleteRelease(page, "Another Film");
});

test("changing a release's films keeps its watch history", async ({ page }) => {
  await page.route("**/api/tmdb/search?*", (route) =>
    route.fulfill({
      json: { results: [{ tmdbId: 990001, title: "Swapped Film", year: 1977, originalTitle: null, posterUrl: null }] },
    }),
  );
  await addRelease(page, { film: "Swapped Film", year: "1977", spine: "31", own: true });
  const releaseUrl = page.url();
  await page.getByRole("button", { name: "Log a watch" }).click();
  await field(page, "Watched on").fill("2026-05-05");
  await page.getByRole("button", { name: "Save watch" }).click();
  await expect(page.getByRole("heading", { name: "Watches (1)" })).toBeVisible();

  // Replacing a manual film with its TMDB entry carries the history over.
  await page.goto(`${releaseUrl}/edit`);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search TMDB for a film" }).fill("Swapped");
  await page.getByRole("button", { name: /Swapped Film/ }).click();
  await expect(page.getByText("TMDB #990001")).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "My copies (1)" })).toBeVisible();
  await expect.soft(page.getByRole("heading", { name: "Watches (1)" })).toBeVisible();

  // Swapping in a different film doesn't, but editing that old watch keeps the copy it was watched from.
  await page.goto(`${releaseUrl}/edit`);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await pickFilm(page, "Other Film", "1978");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Watches (0)" })).toBeVisible();
  await page.goto("/watches");
  const entry = page.getByRole("list", { name: "Watches" }).getByRole("listitem").filter({ hasText: "2026-05-05" });
  await entry.getByRole("button", { name: "Edit watch" }).click();
  await field(page, "Rating").selectOption("8");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
  await expect(entry.getByRole("img", { name: "Rated 4 out of 5" })).toBeVisible();
  await expect(entry).toContainText("from Swapped Film");
  await entry.getByRole("button", { name: "Remove watch" }).click();
  await deleteRelease(page, "Swapped Film");
});

/** Search TMDB (answered here, since the tests run without a key) and pick the one result. */
async function pickTmdbFilm(page: Page, film: { tmdbId: number; title: string; year: number }) {
  await page.unroute("**/api/tmdb/search?*");
  await page.route("**/api/tmdb/search?*", (route) =>
    route.fulfill({ json: { results: [{ ...film, originalTitle: null, posterUrl: null }] } }),
  );
  await page.getByRole("searchbox", { name: "Search TMDB for a film" }).fill(film.title);
  await page.getByRole("button", { name: new RegExp(`${film.title}.*${film.year}`) }).click();
  await expect(page.getByText(`TMDB #${film.tmdbId}`).filter({ visible: true })).toBeVisible();
}

async function openFilmWish(page: Page) {
  await page.goto("/wishlist");
  await page.getByText("Wish for a film, any edition").click();
}

test("choosing an edition clears the wish when its manual film is swapped for the TMDB one", async ({ page }) => {
  await openFilmWish(page);
  await pickFilm(page, "Chosen Twin", "1977");
  await page.getByRole("button", { name: "Add to wishlist" }).click();
  await wishRow(page, "Chosen Twin").getByRole("link", { name: "Choose edition" }).click();
  await expect(page.getByText("Adding the edition you want of")).toBeVisible();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await pickTmdbFilm(page, { tmdbId: 990011, title: "Chosen Twin", year: 1977 });
  await field(page, "Label / line").selectOption({ label: "88 Films" });
  await page.getByRole("button", { name: "Add release" }).click();
  await expect(page).toHaveURL(/\/releases\/\d+$/);
  await page.goto("/wishlist");
  await expect(wishRow(page, "Chosen Twin")).toHaveCount(1);
  await expect(wishRow(page, "Chosen Twin")).toContainText("88 Films · BD");
  await deleteRelease(page, "Chosen Twin");
});

test("a TMDB wish recognizes an owned film that was typed by hand, and the reverse", async ({ page }) => {
  await addRelease(page, { film: "Owned Twin", year: "1980", spine: "51", own: true });
  await openFilmWish(page);
  await pickTmdbFilm(page, { tmdbId: 990012, title: "Owned Twin", year: 1981 });
  await page.getByRole("button", { name: "Add to wishlist" }).click();
  await expect(wishRow(page, "Owned Twin")).toContainText("you own a copy");

  // Typing it by hand now finds the TMDB film, which is already wished for.
  await openFilmWish(page);
  await pickFilm(page, "owned twin", "1980");
  await page.getByRole("button", { name: "Add to wishlist" }).click();
  await expect(page.getByText("Already on your wishlist.")).toBeVisible();
  await wishRow(page, "Owned Twin").getByRole("button", { name: "Remove wish" }).click();
  await expect(wishRow(page, "Owned Twin")).toHaveCount(0);
  await deleteRelease(page, "Owned Twin");
});

test("merging two wished-for films combines their wishes", async ({ page }) => {
  await openFilmWish(page);
  await pickFilm(page, "Double Wish", "1979");
  await field(page, "Priority").selectOption({ label: "Must have" });
  await field(page, "Target price").fill("30");
  await field(page, "Notes").fill("Typed note");
  await page.getByRole("button", { name: "Add to wishlist" }).click();
  await expect(wishRow(page, "Double Wish")).toHaveCount(1);

  // Two years apart: a different film as far as the app can tell.
  await openFilmWish(page);
  await pickTmdbFilm(page, { tmdbId: 990013, title: "Double Wish", year: 1977 });
  await field(page, "Target price").fill("25");
  await field(page, "Notes").fill("TMDB note");
  await page.getByRole("button", { name: "Add to wishlist" }).click();
  await expect(wishRow(page, "Double Wish")).toHaveCount(2);

  // TMDB corrects the year, so the two now match.
  await openFilmWish(page);
  await pickTmdbFilm(page, { tmdbId: 990013, title: "Double Wish", year: 1978 });
  await page.getByRole("button", { name: "Add to wishlist" }).click();
  await expect(page.getByText("Already on your wishlist.")).toBeVisible();
  const row = wishRow(page, "Double Wish");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Must have");
  await expect(row).toContainText("target $25.00");
  await expect(row).toContainText("TMDB note");
  await expect(row).toContainText("Typed note");
  await row.getByRole("button", { name: "Remove wish" }).click();
  await expect(row).toHaveCount(0);
});

test("an open watch form follows a change of the release's film", async ({ page }) => {
  await addRelease(page, { film: "Wrong Film", year: "1960", spine: "61", own: true });
  await page.getByRole("button", { name: "Log a watch" }).click();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Edit release" })).toBeVisible(); // or Remove would hit the copy
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await pickFilm(page, "Right Film", "1961");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/releases\/\d+$/);
  await expect(page.getByText("Right Film").filter({ visible: true }).first()).toBeVisible();
  // The form was left open; it has to log the film the release holds now.
  await page.getByRole("button", { name: "Save watch" }).click();
  await expect(page.getByRole("heading", { name: "Watches (1)" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Watches" })).toContainText("Right Film");
  await page.getByRole("button", { name: "Remove watch" }).click();
  await deleteRelease(page, "Wrong Film");
});
