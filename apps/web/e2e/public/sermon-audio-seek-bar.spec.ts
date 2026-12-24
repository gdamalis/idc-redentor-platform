/**
 * ICR-252: e2e coverage for the sermon audio seek bar hit area, pointer/touch/keyboard
 * seeking, and WCAG 1.4.11 (>= 3:1) non-text contrast in light and dark themes.
 *
 * Content is non-deterministic across previews/staging: this suite discovers the first
 * sermon on /es-AR/predicas that renders an audio player and skips cleanly if none exists.
 * Read-only — no writes (no likes, no forms).
 */
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";

const LOCALE = "es-AR";
const MAX_SERMONS_TO_SCAN = 10;
const CONSENT_STORAGE_KEY = "analytics-consent";

/**
 * Opens a browser context with analytics consent pre-set to "denied" so the
 * fixed bottom ConsentBanner does not overlap the scrolled seek bar on narrow
 * viewports, while keeping zero third-party analytics requests and zero writes.
 */
async function createContextWithConsentDenied(
  browser: Browser,
  options: BrowserContextOptions,
): Promise<BrowserContext> {
  const context = await browser.newContext(options);
  await context.addInitScript((storageKey) => {
    try {
      localStorage.setItem(storageKey, "denied");
    } catch {
      // Ignore storage errors on opaque origins (e.g. about:blank).
    }
  }, CONSENT_STORAGE_KEY);
  return context;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Rgb = readonly [number, number, number];

function relativeLuminance([r, g, b]: Rgb): number {
  const channel = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const lumA = relativeLuminance(a);
  const lumB = relativeLuminance(b);
  const [hi, lo] = lumA > lumB ? [lumA, lumB] : [lumB, lumA];
  return (hi + 0.05) / (lo + 0.05);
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
      const context = await createContextWithConsentDenied(browser, {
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
    const context = await createContextWithConsentDenied(browser, {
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
        expect(
          Math.abs(audioState.currentTime - valueAt75),
        ).toBeLessThanOrEqual(1);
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
      const context = await createContextWithConsentDenied(browser, {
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

        const { surfaceRgb, trackRgb, fillRgb, thumbGeometry } =
          await scrubber.evaluate((inputEl: HTMLInputElement) => {
            const wrapper = inputEl.parentElement;
            const track = wrapper?.querySelector<HTMLElement>(
              '[data-slot="seek-track"]',
            );
            const fill = wrapper?.querySelector<HTMLElement>(
              '[data-slot="seek-fill"]',
            );
            const playerCard = wrapper?.parentElement?.parentElement;

            if (!track || !fill || !playerCard) {
              throw new Error(
                "Missing seek-track, seek-fill, or player surface",
              );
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

            const surfaceLayers: string[] = [];
            let ancestor: Element | null = playerCard;
            while (ancestor) {
              surfaceLayers.unshift(getComputedStyle(ancestor).backgroundColor);
              ancestor = ancestor.parentElement;
            }

            const trackBg = getComputedStyle(track).backgroundColor;
            const fillBg = getComputedStyle(fill).backgroundColor;
            const rect = inputEl.getBoundingClientRect();
            const parsedRootFontSize = parseFloat(
              getComputedStyle(document.documentElement).fontSize,
            );
            const rootFontSize =
              Number.isFinite(parsedRootFontSize) && parsedRootFontSize > 0
                ? parsedRootFontSize
                : 16;

            return {
              surfaceRgb: paintOver(surfaceLayers),
              trackRgb: paintOver([...surfaceLayers, trackBg]),
              fillRgb: paintOver([...surfaceLayers, fillBg]),
              thumbGeometry: {
                width: rect.width,
                height: rect.height,
                min: inputEl.min === "" ? 0 : Number(inputEl.min),
                max: inputEl.max === "" ? 0 : Number(inputEl.max),
                value: inputEl.value === "" ? 0 : Number(inputEl.value),
                rootFontSize,
              },
            };
          });

        // Chromium's getComputedStyle(input, "::-webkit-slider-thumb") ignores shadow-DOM
        // pseudo-elements and returns the host <input>'s transparent background. Sample the
        // painted thumb fill directly from the rendered scrubber screenshot instead.
        const pngBase64 = (
          await scrubber.screenshot({ animations: "disabled" })
        ).toString("base64");

        const thumbSamples = await page.evaluate(
          async ({ b64, geometry }) => {
            const raw = atob(b64);
            const bytes = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i += 1) {
              bytes[i] = raw.charCodeAt(i);
            }

            const bitmap = await createImageBitmap(
              new Blob([bytes], { type: "image/png" }),
            );
            try {
              const canvas = document.createElement("canvas");
              canvas.width = bitmap.width;
              canvas.height = bitmap.height;
              const ctx = canvas.getContext("2d");
              if (!ctx) throw new Error("2D canvas context unavailable");
              ctx.drawImage(bitmap, 0, 0);

              // Thumb is h-4.5 w-4.5 (1.125rem = 18px at 16px root) with a 2px border
              // (14px solid inner fill, radius 7px); the visual track is h-1.5 (6px, ±3px).
              // Sampling at ±5px vertically from the thumb center sits strictly inside the
              // solid thumb fill and outside the track, so an invisible thumb cannot pass.
              const thumbDiameter = geometry.rootFontSize * 1.125;
              const verticalOffset = (geometry.rootFontSize * 5) / 16;
              const span = geometry.max - geometry.min;
              const ratio =
                span > 0
                  ? Math.min(
                      1,
                      Math.max(0, (geometry.value - geometry.min) / span),
                    )
                  : 0;
              const thumbCenterX =
                thumbDiameter / 2 +
                ratio * Math.max(0, geometry.width - thumbDiameter);
              const midY = geometry.height / 2;

              const scaleX = bitmap.width / geometry.width;
              const scaleY = bitmap.height / geometry.height;
              const sampleAt = (
                cssX: number,
                cssY: number,
              ): [number, number, number] => {
                const px = Math.max(
                  0,
                  Math.min(bitmap.width - 1, Math.round(cssX * scaleX)),
                );
                const py = Math.max(
                  0,
                  Math.min(bitmap.height - 1, Math.round(cssY * scaleY)),
                );
                const data = ctx.getImageData(px, py, 1, 1).data;
                return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0];
              };

              return {
                above: sampleAt(thumbCenterX, midY - verticalOffset),
                below: sampleAt(thumbCenterX, midY + verticalOffset),
              };
            } finally {
              bitmap.close();
            }
          },
          { b64: pngBase64, geometry: thumbGeometry },
        );

        const ratios = {
          track: contrastRatio(trackRgb, surfaceRgb),
          fill: contrastRatio(fillRgb, surfaceRgb),
          thumb: Math.min(
            contrastRatio(thumbSamples.above, surfaceRgb),
            contrastRatio(thumbSamples.below, surfaceRgb),
          ),
        };

        expect(ratios.track).toBeGreaterThanOrEqual(3);
        expect(ratios.fill).toBeGreaterThanOrEqual(3);
        expect(ratios.thumb).toBeGreaterThanOrEqual(3);
      } finally {
        await context.close();
      }
    });
  }
});
