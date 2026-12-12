import { expect, test } from "@playwright/test";
import {
  openCatalog,
  openOverlay,
  overlayCount,
  overlaySections,
  sectionLocator,
  sections,
  themes,
} from "./fixtures";

for (const theme of themes) {
  test.describe(`catalog, ${theme} theme`, () => {
    test.use({ colorScheme: theme });

    for (const section of sections) {
      test(`section ${section.id}`, async ({ page }) => {
        await openCatalog(page, theme);
        const locator = sectionLocator(page, section.id);
        await expect(locator).toBeVisible();
        await expect(locator).toHaveScreenshot(`${theme}-${section.id}.png`);
      });
    }

    for (const section of overlaySections) {
      test(`overlay ${section.id}`, async ({ page }) => {
        await openCatalog(page, theme);
        const count = await overlayCount(page, section.id);
        expect(count).toBeGreaterThan(0);
        for (let index = 0; index < count; index += 1) {
          // One state per screenshot: a fresh page for every trigger.
          if (index > 0) await openCatalog(page, theme);
          await openOverlay(page, section, index);
          await expect(page).toHaveScreenshot(
            `${theme}-overlay-${section.id}-${index}.png`,
          );
        }
      });
    }

    test("keyboard focus on a button", async ({ page }) => {
      await openCatalog(page, theme);
      for (let i = 0; i < 400; i += 1) {
        await page.keyboard.press("Tab");
        const isTarget = await page.evaluate(
          () =>
            document.activeElement?.hasAttribute("data-catalog-focus") ?? false,
        );
        if (isTarget) break;
      }
      await expect(page.locator("[data-catalog-focus]")).toBeFocused();
      await expect(sectionLocator(page, "button")).toHaveScreenshot(
        `${theme}-focus.png`,
      );
    });
  });
}
