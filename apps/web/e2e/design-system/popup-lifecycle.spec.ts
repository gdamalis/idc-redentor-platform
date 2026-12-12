import { expect, test, type Page } from "@playwright/test";
import { openCatalog } from "./fixtures";

// Regression for a popup that left the page inert after closing: Radix hides the background while a
// Select or DropdownMenu is open, and everything must be interactive again once it closes.

const THEME_TOGGLE = "Switch to dark theme";

async function expectPageInteractive(page: Page, trigger: string) {
  await expect(page.locator("[inert]")).toHaveCount(0);
  await expect(page.locator(trigger)).toBeFocused();
  // A click on an unrelated control must go through (an inert page times this out).
  await page
    .getByRole("banner")
    .getByRole("button", { name: THEME_TOGGLE })
    .click({ timeout: 5_000 });
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
}

interface Popup {
  readonly name: string;
  readonly trigger: string;
  readonly content: "listbox" | "menu";
}

const popups: readonly Popup[] = [
  {
    name: "Select",
    trigger: '[data-catalog-open="select"]',
    content: "listbox",
  },
  {
    name: "DropdownMenu",
    trigger: '[data-catalog-open="dropdown-menu"]',
    content: "menu",
  },
];

for (const popup of popups) {
  test.describe(`${popup.name} closes cleanly`, () => {
    test.use({ colorScheme: "light" });

    for (const opener of ["mouse", "keyboard"] as const) {
      test(`opened by ${opener}, closed by Escape`, async ({ page }) => {
        await openCatalog(page, "light");
        const trigger = page.locator(popup.trigger);
        if (opener === "mouse") {
          await trigger.click();
        } else {
          await trigger.focus();
          await page.keyboard.press("Enter");
        }
        await expect(page.getByRole(popup.content)).toBeVisible();
        // The background is inert while open (what the axe fix relies on).
        await expect
          .poll(() => page.locator("[inert]").count())
          .toBeGreaterThan(0);

        await page.keyboard.press("Escape");
        await expect(page.getByRole(popup.content)).toBeHidden();
        await expectPageInteractive(page, popup.trigger);
      });
    }
  });
}

test("Select closes cleanly after picking an option", async ({ page }) => {
  await openCatalog(page, "light");
  await page.locator('[data-catalog-open="select"]').click();
  await page.getByRole("option", { name: "Faith" }).click();
  await expect(page.getByRole("listbox")).toBeHidden();
  await expectPageInteractive(page, '[data-catalog-open="select"]');
});
