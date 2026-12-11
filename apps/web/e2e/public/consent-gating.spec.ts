/**
 * ICR-138: Vercel Analytics, Speed Insights and the Google Maps embed load only
 * after the visitor grants analytics consent. Runs against a deployed preview
 * via BASE_URL (never production).
 *
 * The Vercel packages load from same-origin `/_vercel/*` paths on a deployment,
 * so the forbidden patterns include those paths, not only the vendor hosts.
 * Map assertions skip (with a reason) when the environment's CMS has no map;
 * the Vercel assertions always run.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";

const VERCEL =
  /va\.vercel-scripts\.com|vitals\.vercel-insights\.com|\/_vercel\/(insights|speed-insights)\//;
const MAPS =
  /^https?:\/\/(www\.)?google\.[a-z.]+\/maps|maps\.google\.com|maps\.googleapis\.com|maps\.gstatic\.com/;
const INSIGHTS_SCRIPT = /\/_vercel\/insights\/script\.js/;
const SPEED_SCRIPT = /\/_vercel\/speed-insights\/script\.js/;

const LOCALES = {
  "es-AR": {
    accept: "Está bien",
    decline: "Prefiero que no",
    mapTitle: "Mapa de ubicación de Iglesia de Cristo Redentor",
    openLink: "Ver en Google Maps",
  },
  "en-US": {
    accept: "That's fine",
    decline: "I'd rather not",
    mapTitle: "Location map of Redentor Church of Christ",
    openLink: "Open in Google Maps",
  },
} as const;

type Locale = keyof typeof LOCALES;

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2000);
}

/**
 * True when the environment renders a map slot at all: the placeholder link or
 * the map iframe. Skip only when neither exists; an iframe without consent must
 * fail the test, never skip it.
 */
async function hasMapSlot(page: Page, text: (typeof LOCALES)[Locale]) {
  const link = page.getByRole("link", { name: text.openLink });
  const frame = page.locator(`iframe[title="${text.mapTitle}"]`);
  return (await link.count()) + (await frame.count()) > 0;
}

function trackRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));
  return urls;
}

const matching = (urls: string[], pattern: RegExp) =>
  urls.filter((url) => pattern.test(url));

async function freshPage(
  browser: Browser,
  init?: () => void,
): Promise<{ page: Page; urls: string[]; close: () => Promise<void> }> {
  const context = await browser.newContext();
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  return { page, urls: trackRequests(page), close: () => context.close() };
}

for (const locale of Object.keys(LOCALES) as Locale[]) {
  const text = LOCALES[locale];
  const mapPage = `/${locale}/come-meet-us`;

  test.describe(`consent gating (${locale})`, () => {
    test("no choice: no Vercel and no Maps requests, banner visible", async ({
      browser,
    }) => {
      const { page, urls, close } = await freshPage(browser);
      await page.goto(`/${locale}`);
      await settle(page);
      await page.goto(mapPage);
      await settle(page);

      expect(matching(urls, VERCEL)).toEqual([]);
      await expect(
        page.getByRole("button", { name: text.accept }),
      ).toBeVisible();
      await close();
    });

    test("no choice: no Maps requests and no iframe", async ({ browser }) => {
      const { page, urls, close } = await freshPage(browser);
      await page.goto(mapPage);
      await settle(page);

      test.skip(
        !(await hasMapSlot(page, text)),
        "No CMS map in this environment",
      );

      expect(matching(urls, MAPS)).toEqual([]);
      await expect(page.locator("iframe")).toHaveCount(0);
      await close();
    });

    test("declined via the banner: no Vercel requests after reload", async ({
      browser,
    }) => {
      const { page, urls, close } = await freshPage(browser);
      await page.goto(mapPage);
      await page.getByRole("button", { name: text.decline }).click();
      const reloadStart = urls.length;
      await page.reload();
      await settle(page);

      expect(matching(urls.slice(reloadStart), VERCEL)).toEqual([]);
      await close();
    });

    test("declined via the banner: placeholder link, no Maps requests after reload", async ({
      browser,
    }) => {
      const { page, urls, close } = await freshPage(browser);
      await page.goto(mapPage);
      await settle(page);
      const link = page.getByRole("link", { name: text.openLink });
      test.skip(
        !(await hasMapSlot(page, text)),
        "No CMS map in this environment",
      );

      await page.getByRole("button", { name: text.decline }).click();
      const reloadStart = urls.length;
      await page.reload();
      await settle(page);

      expect(matching(urls.slice(reloadStart), MAPS)).toEqual([]);
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute(
        "href",
        /^(https:\/\/www\.google\.com\/maps|https:\/\/maps\.app\.goo\.gl|https?:\/\/)/,
      );
      await close();
    });

    test("granted via the banner without reload: Vercel scripts requested", async ({
      browser,
    }) => {
      const { page, urls, close } = await freshPage(browser);
      await page.goto(mapPage);
      await settle(page);
      expect(matching(urls, VERCEL)).toEqual([]);

      await page.getByRole("button", { name: text.accept }).click();
      await expect
        .poll(() => matching(urls, INSIGHTS_SCRIPT).length)
        .toBeGreaterThan(0);
      await expect
        .poll(() => matching(urls, SPEED_SCRIPT).length)
        .toBeGreaterThan(0);
      await close();
    });

    test("granted via the banner without reload: the map iframe appears", async ({
      browser,
    }) => {
      const { page, close } = await freshPage(browser);
      await page.goto(mapPage);
      await settle(page);
      test.skip(
        !(await hasMapSlot(page, text)),
        "No CMS map in this environment",
      );

      await page.getByRole("button", { name: text.accept }).click();
      await expect(
        page.locator(`iframe[title="${text.mapTitle}"]`),
      ).toBeVisible();
      await close();
    });

    test("granted, returning visitor: Vercel scripts requested", async ({
      browser,
    }) => {
      const { page, urls, close } = await freshPage(browser, () =>
        localStorage.setItem("analytics-consent", "granted"),
      );
      await page.goto(mapPage);
      await settle(page);

      expect(matching(urls, INSIGHTS_SCRIPT).length).toBeGreaterThan(0);
      expect(matching(urls, SPEED_SCRIPT).length).toBeGreaterThan(0);
      await close();
    });

    test("granted, returning visitor: the map iframe appears", async ({
      browser,
    }) => {
      const { page, close } = await freshPage(browser, () =>
        localStorage.setItem("analytics-consent", "granted"),
      );
      await page.goto(mapPage);
      await settle(page);

      const frame = page.locator(`iframe[title="${text.mapTitle}"]`);
      test.skip(
        !(await hasMapSlot(page, text)),
        "No CMS map in this environment",
      );
      await expect(frame).toBeVisible();
      await close();
    });
  });
}
