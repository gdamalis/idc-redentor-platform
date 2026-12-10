/**
 * ICR-27: non-regression guard for the LazyMotion conversion.
 *
 * Every Framer Motion component now renders through `<MotionScope>` (LazyMotion `strict`), so a
 * missed conversion throws at render and a feature set that never loads leaves reveals stuck at
 * `opacity: 0`. This suite visits the pages that render motion components in both locales and
 * asserts: no page or console error, and no element still carrying an inline `opacity: 0` after
 * scrolling to the bottom. It discovers blog and sermon slugs from the index pages and skips
 * (never fails) when an environment has no content. It never clicks Like (no database writes).
 */
import { expect, test, type Page } from "@playwright/test";

type Locale = "es-AR" | "en-US";
const LOCALES: Locale[] = ["es-AR", "en-US"];

/** Collects uncaught page errors and console errors for the lifetime of a page. */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

/** Scrolls to the bottom in steps so every `whileInView` reveal fires. */
async function scrollThrough(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const step = Math.max(window.innerHeight / 2, 300);
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    window.scrollTo(0, document.body.scrollHeight);
  });
}

async function expectNoStuckReveals(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            Array.from(
              document.querySelectorAll<HTMLElement>("[style]"),
            ).filter((el) =>
              /(^|;|\s)opacity:\s*0(;|$)/.test(el.getAttribute("style") ?? ""),
            ).length,
        ),
      {
        message: "elements still at inline opacity: 0 after scrolling",
        timeout: 10_000,
      },
    )
    .toBe(0);
}

async function firstHref(
  page: Page,
  indexPath: string,
  prefix: string,
): Promise<string | null> {
  const res = await page.goto(indexPath);
  expect(res?.status()).toBeLessThan(400);
  const link = page.locator(`a[href^="${prefix}/"]`).first();
  if ((await link.count()) === 0) return null;
  return link.getAttribute("href");
}

for (const locale of LOCALES) {
  test.describe(`Motion LazyMotion scope — ${locale}`, () => {
    const staticRoutes = [
      "",
      "/community",
      "/come-meet-us",
      "/blog",
      "/predicas",
    ];

    for (const route of staticRoutes) {
      test(`${route || "/"} renders and finishes its reveals without errors`, async ({
        page,
      }) => {
        const errors = collectErrors(page);
        const res = await page.goto(`/${locale}${route}`);
        expect(res?.status()).toBeLessThan(400);
        await scrollThrough(page);
        await expectNoStuckReveals(page);
        expect(errors).toEqual([]);
      });
    }

    test("come-meet-us keeps the lazy map iframe when the event banner exists", async ({
      page,
    }) => {
      await page.goto(`/${locale}/come-meet-us`);
      const iframe = page.locator('iframe[loading="lazy"]');
      test.skip(
        (await iframe.count()) === 0,
        "No event banner in this environment",
      );
      await expect(iframe.first()).toHaveAttribute("src", /google\.com\/maps/);
    });

    test("first blog post renders and finishes its reveals without errors", async ({
      page,
    }) => {
      const errors = collectErrors(page);
      const href = await firstHref(page, `/${locale}/blog`, `/${locale}/blog`);
      test.skip(!href, "No blog posts in this environment");
      const res = await page.goto(href!);
      expect(res?.status()).toBeLessThan(400);
      await scrollThrough(page);
      await expectNoStuckReveals(page);
      expect(errors).toEqual([]);
    });

    test("first sermon renders and finishes its reveals without errors", async ({
      page,
    }) => {
      const errors = collectErrors(page);
      const href = await firstHref(
        page,
        `/${locale}/predicas`,
        `/${locale}/predicas`,
      );
      test.skip(!href, "No sermons in this environment");
      const res = await page.goto(href!);
      expect(res?.status()).toBeLessThan(400);
      await scrollThrough(page);
      await expectNoStuckReveals(page);
      expect(errors).toEqual([]);
    });
  });

  test.describe(`Motion LazyMotion scope, reduced motion — ${locale}`, () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });

    test("sermon detail renders the audio player without errors", async ({
      page,
    }) => {
      const errors = collectErrors(page);
      const href = await firstHref(
        page,
        `/${locale}/predicas`,
        `/${locale}/predicas`,
      );
      test.skip(!href, "No sermons in this environment");
      const res = await page.goto(href!);
      expect(res?.status()).toBeLessThan(400);
      const player = page.locator("audio");
      test.skip((await player.count()) === 0, "First sermon has no audio");
      await expect(
        page
          .getByRole("button")
          .filter({ has: page.locator("svg") })
          .first(),
      ).toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}
