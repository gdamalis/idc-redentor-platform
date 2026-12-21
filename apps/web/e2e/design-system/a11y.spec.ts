import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  openCatalog,
  expectDeclaredStates,
  openOverlay,
  overlayScope,
  overlayStates,
  themes,
} from "./fixtures";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * No rule disabled and nothing excluded; only serious and critical findings fail the run. With
 * `scope`, axe analyses only the elements it matches instead of the whole document.
 */
async function seriousViolations(page: Page, scope?: string) {
  const builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
  const { violations } = await (
    scope ? builder.include(scope) : builder
  ).analyze();
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      targets: v.nodes.map((n) => n.target.join(" ")),
    }));
}

for (const theme of themes) {
  test.describe(`axe, ${theme} theme`, () => {
    test.use({ colorScheme: theme });

    test("catalog page", async ({ page }) => {
      await openCatalog(page, theme);
      expect(await seriousViolations(page)).toEqual([]);
    });

    for (const { section, index } of overlayStates) {
      test(`overlay ${section.id} #${index}`, async ({ page }) => {
        await openCatalog(page, theme);
        await expectDeclaredStates(page, section);
        await openOverlay(page, section, index);
        // The catalog page is scanned whole by "catalog page". Scanning the long page again for each
        // open state cost more than 30 s under load, so scan only the open overlay's own element.
        // axe passes an include that matches nothing, so first prove the scope is exactly one
        // visible element: the one scanned.
        const scope = section.overlay!.scope;
        await expect(overlayScope(page, section)).toHaveCount(1);
        await expect(overlayScope(page, section)).toBeVisible();
        expect(await seriousViolations(page, scope)).toEqual([]);
      });
    }
  });
}
