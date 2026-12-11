/**
 * ICR-248: fonts, theme provider and theme toggle live in @idcr/ui. This spec
 * guards the move on the public site: Outfit / Playfair Display still compute,
 * the stored or system theme is on <html> before hydration (no flash of the
 * wrong theme), the toggle flips and persists the theme, and nothing warns
 * about hydration. Runs against a deployed preview or staging via BASE_URL.
 */
import { expect, test, type Page } from "@playwright/test";

const LOCALES = [
  { path: "/es-AR", toDark: "Cambiar a modo oscuro" },
  { path: "/en-US", toDark: "Switch to dark mode" },
] as const;

async function recordHtmlClassAtDomContentLoaded(page: Page): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { __htmlClassAtDcl: string }).__htmlClassAtDcl =
        document.documentElement.className;
    });
  });
}

for (const { path, toDark } of LOCALES) {
  test.describe(`theme and fonts on ${path}`, () => {
    for (const scheme of ["dark", "light"] as const) {
      test(`system ${scheme} preference is applied before hydration`, async ({
        browser,
      }) => {
        const context = await browser.newContext({ colorScheme: scheme });
        const page = await context.newPage();
        await recordHtmlClassAtDomContentLoaded(page);
        await page.goto(path);

        const htmlClass = await page.evaluate(
          () =>
            (window as unknown as { __htmlClassAtDcl: string })
              .__htmlClassAtDcl,
        );
        expect(/\bdark\b/.test(htmlClass)).toBe(scheme === "dark");
        await context.close();
      });
    }

    test("body is Outfit, headings are Playfair Display, no hydration warnings", async ({
      page,
    }) => {
      const messages: string[] = [];
      page.on("console", (message) => messages.push(message.text()));
      await page.goto(path);
      await page.waitForLoadState("networkidle");

      const fonts = await page.evaluate(async () => {
        await document.fonts.ready;
        const heading = document.querySelector("h1, h2, h3");
        return {
          body: getComputedStyle(document.body).fontFamily,
          heading: heading ? getComputedStyle(heading).fontFamily : "",
        };
      });
      expect(fonts.body).toMatch(/Outfit/);
      expect(fonts.heading).toMatch(/Playfair Display/);
      expect(messages.filter((text) => /hydrat/i.test(text))).toEqual([]);
    });

    test("the desktop toggle flips <html class> and the choice survives a reload", async ({
      browser,
    }) => {
      const context = await browser.newContext({ colorScheme: "light" });
      const page = await context.newPage();
      await page.goto(path);

      await page.getByRole("button", { name: toDark }).first().click();
      await expect(page.locator("html")).toHaveClass(/\bdark\b/);
      expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe(
        "dark",
      );

      await page.reload();
      await expect(page.locator("html")).toHaveClass(/\bdark\b/);
      await context.close();
    });
  });
}
