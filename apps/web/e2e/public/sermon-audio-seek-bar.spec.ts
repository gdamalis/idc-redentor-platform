/**
 * ICR-252: e2e coverage for the sermon audio seek bar hit area, pointer/touch/keyboard
 * seeking, and WCAG 1.4.11 (>= 3:1) non-text contrast in light and dark themes.
 *
 * Content is non-deterministic across previews/staging: this suite discovers the first
 * sermon on /es-AR/predicas that renders an audio player and skips cleanly if none exists.
 * Read-only — no writes (no likes, no forms).
 */
import { expect, test, type Page } from "@playwright/test";

const LOCALE = "es-AR";
const MAX_SERMONS_TO_SCAN = 10;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

/**
 * Discovers the first sermon URL on /es-AR/predicas that renders an audio player
 * (`input[type="range"]`), or returns null if none is found.
 */
async function findSermonWithAudio(page: Page): Promise<string | null> {
  const res = await page.goto(`/${LOCALE}/predicas`);
  expect(res?.status()).toBeLessThan(400);

  const hrefs = await page
    .locator(`a[href^="/${LOCALE}/predicas/"]`)
    .evaluateAll((anchors) => {
      const unique = new Set<string>();
      for (const anchor of anchors) {
        const href = anchor.getAttribute("href");
        if (href) unique.add(href);
      }
      return Array.from(unique);
    });

  for (const href of hrefs.slice(0, MAX_SERMONS_TO_SCAN)) {
    const detailRes = await page.goto(href);
    expect(detailRes?.status()).toBeLessThan(400);
    if ((await page.locator('input[type="range"]').count()) > 0) {
      return href;
    }
  }

  return null;
}

test.describe("Sermon audio seek bar — hit target & layout (AC 1)", () => {
  const viewports = [
    {
      name: "375x812 narrow viewport",
      viewport: { width: 375, height: 812 },
      hasTouch: false,
      isMobile: false,
    },
    {
      name: "375x812 touch phone",
      viewport: { width: 375, height: 812 },
      hasTouch: true,
      isMobile: true,
    },
    {
      name: "1024x768 coarse-pointer tablet",
      viewport: { width: 1024, height: 768 },
      hasTouch: true,
      isMobile: true,
    },
  ] as const;

  for (const cfg of viewports) {
    test(`${cfg.name}: >=44px hit box with zero overlap and full-box hit testing`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: cfg.viewport,
        hasTouch: cfg.hasTouch,
        isMobile: cfg.isMobile,
      });
      const page = await context.newPage();

      try {
        const sermonHref = await findSermonWithAudio(page);
        test.skip(
          !sermonHref,
          "No sermon with audio player found in this environment",
        );

        if (cfg.isMobile) {
          const isCoarse = await page.evaluate(
            () => window.matchMedia("(pointer: coarse)").matches,
          );
          expect(isCoarse).toBe(true);
        }

        const scrubber = page.locator('input[type="range"]').first();
        await scrubber.scrollIntoViewIfNeeded();
        await expect(scrubber).toBeVisible();

        const controlsRow = scrubber.locator("xpath=../..");
        const buttons = controlsRow.locator("button");
        expect(await buttons.count()).toBeGreaterThanOrEqual(2);

        const playButton = buttons.first();
        const speedButton = buttons.last();

        const [scrubberBox, playBox, speedBox] = await Promise.all([
          scrubber.boundingBox(),
          playButton.boundingBox(),
          speedButton.boundingBox(),
        ]);

        expect(scrubberBox).not.toBeNull();
        expect(playBox).not.toBeNull();
        expect(speedBox).not.toBeNull();

        expect(scrubberBox!.height).toBeGreaterThanOrEqual(44);
        expect(scrubberBox!.width).toBeGreaterThanOrEqual(44);

        expect(rectsOverlap(scrubberBox!, playBox!)).toBe(false);
        expect(rectsOverlap(scrubberBox!, speedBox!)).toBe(false);

        const hitTargets = await scrubber.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const midX = rect.left + rect.width / 2;
          const topHit = document.elementFromPoint(midX, rect.top + 4);
          const bottomHit = document.elementFromPoint(midX, rect.bottom - 4);
          return {
            topIsScrubber: topHit === el,
            bottomIsScrubber: bottomHit === el,
          };
        });

        expect(hitTargets).toEqual({
          topIsScrubber: true,
          bottomIsScrubber: true,
        });
      } finally {
        await context.close();
      }
    });
  }
});

test.describe("Sermon audio seek bar — tap, drag, and keyboard stepping (AC 2)", () => {
  test("upper-band tap, horizontal drag (25% -> 75%), and ArrowRight/ArrowLeft update seek state", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();

    try {
      const sermonHref = await findSermonWithAudio(page);
      test.skip(
        !sermonHref,
        "No sermon with audio player found in this environment",
      );

      const scrubber = page.locator('input[type="range"]').first();
      await scrubber.scrollIntoViewIfNeeded();
      await expect(scrubber).toBeVisible();

      // Wait briefly for duration to be seeded or loaded from audio metadata.
      await expect
        .poll(async () => Number((await scrubber.getAttribute("max")) ?? "0"), {
          timeout: 5_000,
        })
        .toBeGreaterThan(0);

      const initialValueText = await scrubber.getAttribute("aria-valuetext");
      expect(initialValueText).toMatch(/^\d+:\d{2}\s*\/\s*\d+:\d{2}$/);

      const box = await scrubber.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);

      // 1. Tap in the upper band of the 44px hit box (y + 8 is outside the centered 6px visual track).
      await page.mouse.click(box!.x + box!.width * 0.4, box!.y + 8);

      const afterTapValue = Number(await scrubber.inputValue());
      const afterTapValueText = await scrubber.getAttribute("aria-valuetext");
      expect(afterTapValue).toBeGreaterThan(0);
      expect(afterTapValueText).not.toBe(initialValueText);

      // 2. Drag across the seek bar from 25% to 75%.
      const midY = box!.y + box!.height / 2;
      const x25 = box!.x + box!.width * 0.25;
      const x75 = box!.x + box!.width * 0.75;

      await page.mouse.click(x25, midY);
      const valueAt25 = Number(await scrubber.inputValue());

      await page.mouse.move(x25, midY);
      await page.mouse.down();
      await page.mouse.move(x75, midY, { steps: 10 });
      await page.mouse.up();

      const valueAt75 = Number(await scrubber.inputValue());
      const afterDragValueText = await scrubber.getAttribute("aria-valuetext");
      expect(valueAt75).toBeGreaterThan(valueAt25);
      expect(afterDragValueText).toMatch(/^\d+:\d{2}\s*\/\s*\d+:\d{2}$/);

      // When the hidden <audio> element has loaded metadata, verify audio.currentTime matches.
      const audioState = await page.evaluate(() => {
        const audio = document.querySelector("audio");
        if (!audio) return null;
        return {
          readyState: audio.readyState,
          currentTime: audio.currentTime,
        };
      });
      if (audioState && audioState.readyState >= 1) {
        expect(Math.abs(audioState.currentTime - valueAt75)).toBeLessThanOrEqual(
          1,
        );
      }

      // 3. Keyboard ArrowRight (+1s) and ArrowLeft (-1s) stepping.
      await scrubber.focus();
      const beforeKeys = Number(await scrubber.inputValue());
      const beforeKeysText = await scrubber.getAttribute("aria-valuetext");

      await page.keyboard.press("ArrowRight");
      const afterRight = Number(await scrubber.inputValue());
      const afterRightText = await scrubber.getAttribute("aria-valuetext");
      expect(afterRight).toBe(beforeKeys + 1);
      expect(afterRightText).not.toBe(beforeKeysText);

      await page.keyboard.press("ArrowLeft");
      const afterLeft = Number(await scrubber.inputValue());
      const afterLeftText = await scrubber.getAttribute("aria-valuetext");
      expect(afterLeft).toBe(beforeKeys);
      expect(afterLeftText).toBe(beforeKeysText);
    } finally {
      await context.close();
    }
  });
});

test.describe("Sermon audio seek bar — WCAG 1.4.11 >=3:1 contrast (AC 3)", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`${scheme} mode: unfilled track, progress fill, and thumb meet >=3:1 contrast`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        colorScheme: scheme,
        viewport: { width: 375, height: 812 },
      });
      const page = await context.newPage();

      try {
        const sermonHref = await findSermonWithAudio(page);
        test.skip(
          !sermonHref,
          "No sermon with audio player found in this environment",
        );

        await expect(page.locator("html")).toHaveClass(
          scheme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b).*$/,
        );

        const scrubber = page.locator('input[type="range"]').first();
        await scrubber.scrollIntoViewIfNeeded();
        await expect(scrubber).toBeVisible();

        const ratios = await scrubber.evaluate((inputEl) => {
          const wrapper = inputEl.parentElement;
          const track = wrapper?.querySelector<HTMLElement>(
            '[data-slot="seek-track"]',
          );
          const fill = wrapper?.querySelector<HTMLElement>(
            '[data-slot="seek-fill"]',
          );
          const playerCard = wrapper?.parentElement?.parentElement;

          if (!track || !fill || !playerCard) {
            throw new Error("Missing seek-track, seek-fill, or player surface");
          }

          const canvas = document.createElement("canvas");
          canvas.width = 1;
          canvas.height = 1;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("2D canvas context unavailable");

          // Paint ancestors bottom-up to resolve any translucent oklab/rgb washes cleanly.
          const paintOver = (layers: string[]): [number, number, number] => {
            ctx.clearRect(0, 0, 1, 1);
            for (const color of layers) {
              ctx.fillStyle = color;
              ctx.fillRect(0, 0, 1, 1);
            }
            const data = ctx.getImageData(0, 0, 1, 1).data;
            return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0];
          };

          const luminance = ([r, g, b]: [number, number, number]): number => {
            const chan = (c: number) => {
              const v = c / 255;
              return v <= 0.03928
                ? v / 12.92
                : Math.pow((v + 0.055) / 1.055, 2.4);
            };
            return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
          };

          const contrast = (
            a: [number, number, number],
            b: [number, number, number],
          ): number => {
            const lumA = luminance(a);
            const lumB = luminance(b);
            const [hi, lo] = lumA > lumB ? [lumA, lumB] : [lumB, lumA];
            return (hi + 0.05) / (lo + 0.05);
          };

          const surfaceLayers: string[] = [];
          let ancestor: Element | null = playerCard;
          while (ancestor) {
            surfaceLayers.unshift(getComputedStyle(ancestor).backgroundColor);
            ancestor = ancestor.parentElement;
          }

          const trackBg = getComputedStyle(track).backgroundColor;
          const fillBg = getComputedStyle(fill).backgroundColor;
          const thumbBg = getComputedStyle(
            inputEl,
            "::-webkit-slider-thumb",
          ).backgroundColor;

          const surfaceRgb = paintOver(surfaceLayers);
          const trackRgb = paintOver([...surfaceLayers, trackBg]);
          const fillRgb = paintOver([...surfaceLayers, fillBg]);
          const thumbRgb = paintOver([...surfaceLayers, thumbBg]);

          return {
            track: contrast(trackRgb, surfaceRgb),
            fill: contrast(fillRgb, surfaceRgb),
            thumb: contrast(thumbRgb, surfaceRgb),
          };
        });

        expect(ratios.track).toBeGreaterThanOrEqual(3);
        expect(ratios.fill).toBeGreaterThanOrEqual(3);
        expect(ratios.thumb).toBeGreaterThanOrEqual(3);
      } finally {
        await context.close();
      }
    });
  }
});
