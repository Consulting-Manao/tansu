import { expect, test } from "./helpers/app";

// The kit page needs no wallet and no network.
test.beforeEach(async ({ page }) => {
  await page.goto("/kit/");
  await expect(
    page.getByRole("heading", { name: "The Tansu kit" }),
  ).toBeVisible();
});

test("every control is named and every field labelled", async ({ page }) => {
  const unnamed = await page.evaluate(() =>
    [...document.querySelectorAll("button, a[href], input, select, textarea")]
      .filter((element) => {
        const control = element as HTMLElement;
        const labelled =
          control.getAttribute("aria-label") ||
          (control as HTMLInputElement).labels?.length ||
          control.textContent?.trim();
        return !labelled;
      })
      .map((element) => element.outerHTML.slice(0, 80)),
  );
  expect(unnamed).toEqual([]);
  await expect(page.getByLabel("Repository")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByLabel("Repository")).toHaveAccessibleDescription(
    "This repository has no tansu.toml.",
  );
});

test("tabs follow the arrow keys", async ({ page }) => {
  const tabs = page.getByRole("tablist", { name: "Project" });
  await tabs.getByRole("tab", { name: "Overview" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.getByRole("tab", { name: "Code" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(tabs.getByRole("tab", { name: "Code" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("tabpanel")).toHaveText(
    "Maintainers and members.",
  );
});

test("a segment is pressed once chosen", async ({ page }) => {
  const filters = page.getByRole("group", { name: "Show proposals" });
  await filters.getByRole("button", { name: /Active/ }).click();
  await expect(filters.getByRole("button", { name: /Active/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("dark is the same tokens with other values", async ({ page }) => {
  const ground = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await ground();
  await page
    .getByRole("group", { name: "Theme" })
    .getByRole("button", { name: "Dark" })
    .click();
  await expect
    .poll(() =>
      page.evaluate(
        () => getComputedStyle(document.documentElement).colorScheme,
      ),
    )
    .toBe("dark");
  expect(await ground()).not.toBe(light);
});

test("nothing scrolls sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a dialog keeps focus, closes on Escape and gives it back", async ({
  page,
}) => {
  const opener = page.getByRole("button", { name: "Open a dialog" });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Add a badge" });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
  expect(
    await dialog.evaluate((element) =>
      element.contains(document.activeElement),
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("a flow ends in a toast", async ({ page }) => {
  await page.getByRole("button", { name: "Start a flow" }).click();
  await page
    .getByRole("dialog", { name: "Vote" })
    .getByRole("button", { name: "Vote" })
    .click();
  await expect(page.getByText("Step 2 of 4")).toBeVisible();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Close dialog" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("status").filter({ hasText: "Vote recorded" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("an upload that failed after the transaction landed can be tried again", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Fail an upload" }).click();
  const dialog = page.getByRole("dialog", { name: "Something went wrong" });
  await expect(dialog).toContainText("is on-chain, but its files");
  await dialog.getByRole("button", { name: "Try the upload again" }).click();
  await expect(page.getByText("Step 4 of 4")).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Vote recorded" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("a logo stands on a tile it can be seen on, in both themes", async ({
  page,
}) => {
  const white = "rgb(255, 255, 255)";
  const dark = "rgb(30, 22, 48)";
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    for (const [logo, ground] of [
      ["Light transparent logo", dark],
      ["Dark transparent logo", white],
      ["Color transparent logo", white],
      ["Opaque logo", white],
    ] as const) {
      await expect(page.getByAltText(logo).locator("..")).toHaveCSS(
        "background-color",
        ground,
      );
    }
  }
});
