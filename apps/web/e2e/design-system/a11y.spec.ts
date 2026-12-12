import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  openCatalog,
  expectDeclaredStates,
  openOverlay,
  overlayStates,
  themes,
} from "./fixtures";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** No rule disabled and nothing excluded; only serious and critical findings fail the run. */
async function seriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG_TAGS)
    .analyze();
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
        expect(await seriousViolations(page)).toEqual([]);
      });
    }
  });
}
