/**
 * ICR-248: fonts, theme provider and theme toggle live in @idcr/ui. Anonymous
 * check on the login page (no sign-in, no state change): Outfit / Playfair
 * Display still compute, the system theme is on <html> before hydration, and
 * nothing warns about hydration.
 */
import { expect, test } from "@playwright/test";

const PATHS = ["/es-AR/login", "/en-US/login"] as const;

for (const path of PATHS) {
  test.describe(`theme and fonts on ${path}`, () => {
    for (const scheme of ["dark", "light"] as const) {
      test(`system ${scheme} preference is applied before hydration`, async ({
        browser,
      }) => {
        const context = await browser.newContext({ colorScheme: scheme });
        const page = await context.newPage();
        await page.addInitScript(() => {
          document.addEventListener("DOMContentLoaded", () => {
            (
              window as unknown as { __htmlClassAtDcl: string }
            ).__htmlClassAtDcl = document.documentElement.className;
          });
        });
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
  });
}
