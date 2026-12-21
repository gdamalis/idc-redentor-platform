import { expect, type Locator, type Page } from "@playwright/test";
import {
  CATALOG_SECTIONS,
  type CatalogSection,
} from "../../src/app/design-system/_catalog/registry";

export const sections: readonly CatalogSection[] = CATALOG_SECTIONS;
export const overlaySections = sections.filter((s) => s.overlay);

export interface OverlayState {
  readonly section: CatalogSection;
  readonly index: number;
}
/** One entry per overlay state, so each state is its own test with its own time budget. */
export const overlayStates: readonly OverlayState[] = overlaySections.flatMap(
  (section) =>
    Array.from({ length: section.overlay?.states ?? 1 }, (_, index) => ({
      section,
      index,
    })),
);
export const themes = ["light", "dark"] as const;
export type Theme = (typeof themes)[number];

/** Loads the catalog and waits until the page is hydrated, themed and fully painted. */
export async function openCatalog(page: Page, theme: Theme): Promise<void> {
  await page.goto("/design-system");
  // next-themes writes the resolved theme onto <html> once the client has hydrated.
  await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${theme}\\b`));
  // The header toggle is enabled only after hydration.
  await expect(
    page.getByRole("banner").getByRole("button", {
      name: theme === "dark" ? "Switch to light theme" : "Switch to dark theme",
    }),
  ).toBeVisible();
  await settle(page);
}

/** Waits for web fonts and every image (images below the fold are lazy). */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const images = Array.from(document.images);
    images.forEach((img) => (img.loading = "eager"));
    await Promise.all(
      images.map((img) =>
        img.complete
          ? undefined
          : new Promise((r) => (img.onload = img.onerror = r)),
      ),
    );
  });
}

/**
 * Radix Avatar mounts its <img> only after an off-screen Image has loaded, so `settle` cannot see
 * it: under load the screenshot caught the fallback instead of the picture. Sections that draw
 * such images list how many here, and the section test waits for them.
 */
const asyncImages: Readonly<Record<string, number>> = { avatar: 3 };

export async function expectAsyncImages(page: Page, id: string): Promise<void> {
  const count = asyncImages[id];
  if (count === undefined) return;
  await expect(sectionLocator(page, id).locator("img")).toHaveCount(count);
}

export function sectionLocator(page: Page, id: string): Locator {
  return page.locator(`[data-catalog-section="${id}"]`);
}

/** Every trigger the section offers; each opens one overlay state. */
export function overlayTriggers(page: Page, id: string): Locator {
  return page.locator(`[data-catalog-open="${id}"]`);
}

/** Exactly the open overlay's element: the registry's `scope`, never a static page element. */
export function overlayScope(page: Page, section: CatalogSection): Locator {
  return page.locator(section.overlay!.scope);
}

/** Opens the overlay behind trigger `index` of section `id` and waits for it to show. */
export async function openOverlay(
  page: Page,
  section: CatalogSection,
  index: number,
): Promise<void> {
  const trigger = overlayTriggers(page, section.id).nth(index);
  if (section.overlay?.role === "tooltip") {
    // Hover opens it, and the emulated mouse also works in the touch project.
    await trigger.hover();
  } else {
    await trigger.click();
  }
  await expect(overlayScope(page, section)).toHaveCount(1);
  await expect(overlayScope(page, section)).toBeVisible();
  await settle(page);
}

/** Fails when the page draws a different number of triggers than the registry declares. */
export async function expectDeclaredStates(
  page: Page,
  section: CatalogSection,
): Promise<void> {
  await expect(overlayTriggers(page, section.id)).toHaveCount(
    section.overlay?.states ?? 1,
  );
}
