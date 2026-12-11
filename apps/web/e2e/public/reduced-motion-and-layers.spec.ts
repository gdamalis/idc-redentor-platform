/**
 * ICR-249: reduce-motion rule and stacking order of the website.
 *
 * With the device asking for reduced motion, entrances render their final state at once and no
 * CSS transition or animation (the spinner excepted) lasts longer than 0.01s. The layers test opens
 * the share dialog on a blog post and proves the toast viewport and the dropdown layer sit above
 * it. Slugs are discovered from the index pages and the tests skip (never fail) when an
 * environment has no content. Nothing is clicked that writes (no Like, no form submit).
 */
import { expect, test, type Page } from "@playwright/test";

const LOCALE = "es-AR";
const IGNORED_CONSOLE_ERRORS = [/vercel\.live/i];

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (IGNORED_CONSOLE_ERRORS.some((re) => re.test(text))) return;
    errors.push(`console: ${text}`);
  });
  return errors;
}

async function firstHref(
  page: Page,
  indexPath: string,
): Promise<string | null> {
  const res = await page.goto(indexPath);
  expect(res?.status()).toBeLessThan(400);
  const link = page.locator(`a[href^="${indexPath}/"]`).first();
  if ((await link.count()) === 0) return null;
  return link.getAttribute("href");
}

/** Longest transition / animation (seconds) on any element or pseudo-element, spinner excepted. */
async function longestMotionSeconds(page: Page): Promise<number> {
  return page.evaluate(() => {
    const secs = (v: string) =>
      Math.max(
        ...v
          .split(",")
          .map((s) =>
            s.trim().endsWith("ms") ? parseFloat(s) / 1000 : parseFloat(s),
          ),
      );
    let longest = 0;
    for (const el of Array.from(document.querySelectorAll("*"))) {
      for (const pseudo of [null, "::before", "::after"]) {
        const cs = getComputedStyle(el, pseudo);
        longest = Math.max(longest, secs(cs.transitionDuration));
        if (
          cs.animationName !== "none" &&
          !el.classList.contains("animate-spin")
        ) {
          longest = Math.max(longest, secs(cs.animationDuration));
        }
      }
    }
    return longest;
  });
}

test.describe("reduced motion", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  async function expectFinalStateWithoutScrolling(page: Page): Promise<void> {
    // Entrances below the fold are final as soon as the page hydrates: no scrolling here.
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              Array.from(
                document.querySelectorAll<HTMLElement>("[style]"),
              ).filter((el) => {
                if (!/opacity/.test(el.getAttribute("style") ?? ""))
                  return false;
                const cs = getComputedStyle(el);
                return cs.opacity !== "1" || cs.transform !== "none";
              }).length,
          ),
        { message: "entrances not in their final state", timeout: 1_500 },
      )
      .toBe(0);
    expect(await longestMotionSeconds(page)).toBeLessThanOrEqual(0.01);
  }

  for (const route of ["", "/community"]) {
    test(`${route || "/"} shows its final state at once`, async ({ page }) => {
      const errors = collectErrors(page);
      const res = await page.goto(`/${LOCALE}${route}`);
      expect(res?.status()).toBeLessThan(400);
      await expectFinalStateWithoutScrolling(page);
      expect(errors).toEqual([]);
    });
  }

  test("the header highlight is drawn at once", async ({ page }) => {
    await page.goto(`/${LOCALE}/community`);
    const highlight = page.locator("span.animate-highlight").first();
    test.skip((await highlight.count()) === 0, "No highlighted header here");
    await expect
      .poll(() =>
        highlight.evaluate((el) => getComputedStyle(el).backgroundSize),
      )
      .toBe("100% 100%");
  });

  test("a sermon page shows its final state at once", async ({ page }) => {
    const href = await firstHref(page, `/${LOCALE}/predicas`);
    test.skip(!href, "No sermons in this environment");
    await page.goto(href!);
    await expectFinalStateWithoutScrolling(page);
  });
});

test("control: without the preference, transitions still take time", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(`/${LOCALE}/community`);
  expect(await longestMotionSeconds(page)).toBeGreaterThanOrEqual(0.15);
});

test("toasts and dropdowns stack above an open dialog", async ({ page }) => {
  const href = await firstHref(page, `/${LOCALE}/blog`);
  test.skip(!href, "No blog posts in this environment");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(href!);
  await page.getByRole("button", { name: "Compartir" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  const zIndex = (selector: string) =>
    page.evaluate(
      (sel) => getComputedStyle(document.querySelector(sel)!).zIndex,
      selector,
    );
  expect(await zIndex('[role="dialog"]')).toBe("50");
  expect(await zIndex("ol.z-toast")).toBe("100");

  // Probes stand in for a toast and a select list: a real copy-link toast closes the dialog first.
  const box = await dialog.boundingBox();
  const cx = Math.round(box!.x + box!.width / 2);
  const cy = Math.round(box!.y + box!.height / 2);
  const onTop = await page.evaluate(
    ([x, y]) => {
      const probe = (cls: string, tag: string, parent: Element) => {
        const el = document.createElement(tag);
        el.className = cls;
        el.setAttribute("data-probe", "");
        el.style.cssText = `left:${x - 20}px;top:${y - 20}px;width:40px;height:40px;position:fixed;pointer-events:auto;`;
        parent.appendChild(el);
        const hit = document.elementFromPoint(x, y) === el;
        el.remove();
        return hit;
      };
      const viewport = document.querySelector("ol.z-toast")!;
      return {
        dropdown: probe("z-dropdown", "div", document.body),
        toast: probe("z-toast", "li", viewport),
      };
    },
    [cx, cy],
  );
  expect(onTop).toEqual({ dropdown: true, toast: true });
  await expect(page.locator("[data-probe]")).toHaveCount(0);
});
