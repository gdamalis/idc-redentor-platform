import { expect, test, type Page } from "@playwright/test";
import {
  openCatalog,
  overlayScope,
  overlayTriggers,
  sections,
  themes,
} from "./fixtures";

const tooltipSection = sections.find((s) => s.id === "tooltip");
if (!tooltipSection) {
  throw new Error('Catalog registry is missing the "tooltip" section');
}

const TOOLTIP_TEXT = "More information";

async function waitTwoAnimationFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      }),
  );
}

for (const theme of themes) {
  test.describe(`tooltip, ${theme} theme`, () => {
    test.use({ colorScheme: theme });

    test("tooltip opens on hover and closes on Escape", async ({ page }) => {
      await openCatalog(page, theme);
      const trigger = overlayTriggers(page, tooltipSection.id).first();
      const tooltip = overlayScope(page, tooltipSection);

      await trigger.hover();
      await expect(tooltip).toHaveCount(1);
      await expect(tooltip).toBeVisible();
      await expect(tooltip.getByRole("tooltip")).toHaveText(TOOLTIP_TEXT);

      await page.keyboard.press("Escape");
      await expect(tooltip).toBeHidden();
    });

    test("tooltip opens on keyboard Tab and closes on Escape, blur, and user scroll", async ({
      page,
    }) => {
      await openCatalog(page, theme);
      const trigger = overlayTriggers(page, tooltipSection.id).first();
      const tooltip = overlayScope(page, tooltipSection);

      for (let i = 0; i < 400; i += 1) {
        await page.keyboard.press("Tab");
        const isTarget = await page.evaluate(
          () =>
            document.activeElement?.getAttribute("data-catalog-open") ===
            "tooltip",
        );
        if (isTarget) break;
      }

      await expect(trigger).toBeFocused();
      // Let the browser deliver the deferred scroll event from scrolling the off-screen trigger
      // into view before checking that the tooltip stayed open.
      await waitTwoAnimationFrames(page);
      await expect(trigger).toBeFocused();
      await expect(tooltip).toHaveCount(1);
      await expect(tooltip).toBeVisible();
      await expect(tooltip.getByRole("tooltip")).toHaveText(TOOLTIP_TEXT);

      await page.keyboard.press("Escape");
      await expect(tooltip).toBeHidden();

      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(trigger).toBeFocused();
      await waitTwoAnimationFrames(page);
      await expect(tooltip).toHaveCount(1);
      await expect(tooltip).toBeVisible();

      await page.keyboard.press("Tab");
      await expect(tooltip).toBeHidden();

      await page.keyboard.press("Shift+Tab");
      await expect(trigger).toBeFocused();
      await waitTwoAnimationFrames(page);
      await expect(tooltip).toHaveCount(1);
      await expect(tooltip).toBeVisible();

      await page.evaluate(() => window.scrollBy(0, -200));
      await expect(tooltip).toBeHidden();
    });
  });
}
