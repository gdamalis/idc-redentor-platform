/**
 * ICR-32: Missing blog posts, missing sermons, the unbuilt `/who-is-jesus` stub,
 * and unknown `[topic]` routes must return real HTTP 404 responses (never HTTP 200
 * with soft-404 stub text), even with `[locale]/loading.tsx` active.
 * `/sitemap.xml` must omit `/who-is-jesus` until ICR-24 lands.
 *
 * Runs against a deployed preview, staging, or local production build via BASE_URL.
 */
import { expect, test } from "@playwright/test";

interface LocaleCase {
  readonly locale: "es-AR" | "en-US";
  readonly expectedHeading: string;
}

interface MissingRouteCase {
  readonly label: string;
  readonly suffix: string;
}

const LOCALES: readonly LocaleCase[] = [
  { locale: "es-AR", expectedHeading: "Página no encontrada | 404" },
  { locale: "en-US", expectedHeading: "Page not found | 404" },
];

const MISSING_ROUTES: readonly MissingRouteCase[] = [
  { label: "missing blog post", suffix: "/blog/nonexistent-post-icr-32" },
  { label: "missing sermon", suffix: "/predicas/nonexistent-sermon-icr-32" },
  { label: "unbuilt who-is-jesus stub", suffix: "/who-is-jesus" },
  { label: "unknown topic regression guard", suffix: "/no-such-page" },
];

const FORBIDDEN_SOFT_404_STRINGS = [
  "Post not found",
  "Sermon not found",
  "WhoIsJesusPage",
] as const;

for (const { locale, expectedHeading } of LOCALES) {
  for (const { label, suffix } of MISSING_ROUTES) {
    const routePath = `/${locale}${suffix}`;

    test(`browser navigation returns HTTP 404 and localized not-found page on ${routePath} (${label})`, async ({
      page,
    }) => {
      const response = await page.goto(routePath);
      expect(response?.status()).toBe(404);

      await expect(page.locator("h1")).toHaveText(expectedHeading);

      const bodyText = await page.locator("body").innerText();
      for (const forbidden of FORBIDDEN_SOFT_404_STRINGS) {
        expect(bodyText).not.toContain(forbidden);
      }
    });

    test(`direct HTTP GET returns 404 without soft-404 stub markup on ${routePath} (${label})`, async ({
      request,
    }) => {
      const response = await request.get(routePath);
      expect(response.status()).toBe(404);

      const html = await response.text();
      expect(html).toContain(expectedHeading);
      for (const forbidden of FORBIDDEN_SOFT_404_STRINGS) {
        expect(html).not.toContain(forbidden);
      }
    });
  }
}

test("GET /sitemap.xml returns HTTP 200 and omits who-is-jesus", async ({
  request,
}) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);

  const xml = await response.text();
  expect(xml).toContain("<urlset");
  expect(xml).not.toContain("who-is-jesus");
});
