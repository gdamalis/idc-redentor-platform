/**
 * ICR-254: Website 404 pages must apply the resolved theme before first paint,
 * including single-segment unknown routes (`/[locale]/[topic]` -> `notFound()`)
 * that Next.js 16 serves via the `<html id="__next_error__">` recovery shell.
 *
 * Runs against a deployed preview, staging, or local production build via BASE_URL.
 */
import { expect, test, type Page } from "@playwright/test";

interface ThemeSnapshot {
  readonly className: string;
  readonly colorScheme: string;
}

interface PrePaintProbe {
  readonly classHistory: string[];
  dcl: ThemeSnapshot | null;
  firstFrame: ThemeSnapshot | null;
}

interface RouteCase {
  readonly path: string;
  readonly locale: "es-AR" | "en-US";
  readonly kind: "single-segment" | "multi-segment";
}

interface ThemeCase {
  readonly label: string;
  readonly colorScheme: "dark" | "light";
  readonly savedTheme: "dark" | "light" | null;
  readonly expectedTheme: "dark" | "light";
}

interface ViewportCase {
  readonly label: "desktop" | "mobile";
  readonly width: number;
  readonly height: number;
}

const ROUTES: readonly RouteCase[] = [
  { path: "/es-AR/no-such-page", locale: "es-AR", kind: "single-segment" },
  { path: "/en-US/no-such-page", locale: "en-US", kind: "single-segment" },
  { path: "/es-AR/no/such/page", locale: "es-AR", kind: "multi-segment" },
  { path: "/en-US/no/such/page", locale: "en-US", kind: "multi-segment" },
];

const THEME_CASES: readonly ThemeCase[] = [
  {
    label: "OS dark with no saved choice",
    colorScheme: "dark",
    savedTheme: null,
    expectedTheme: "dark",
  },
  {
    label: "saved dark overrides OS light",
    colorScheme: "light",
    savedTheme: "dark",
    expectedTheme: "dark",
  },
  {
    label: "saved light overrides OS dark",
    colorScheme: "dark",
    savedTheme: "light",
    expectedTheme: "light",
  },
];

const VIEWPORTS: readonly ViewportCase[] = [
  { label: "desktop", width: 1280, height: 720 },
  { label: "mobile", width: 390, height: 844 },
];

async function installPrePaintProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const probe: PrePaintProbe = {
      classHistory: [],
      dcl: null,
      firstFrame: null,
    };
    (window as unknown as { __icr254Probe: PrePaintProbe }).__icr254Probe =
      probe;

    const snapshot = (): ThemeSnapshot => ({
      className: document.documentElement.className,
      colorScheme: document.documentElement.style.colorScheme,
    });

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.target === document.documentElement) {
          probe.classHistory.push(document.documentElement.className);
        }
      }
    });
    // `document.documentElement` is null when addInitScript runs before HTML
    // parsing; observing `document` with subtree captures every class mutation
    // on `<html>` starting from the inline <head> script.
    observer.observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });

    const onDomContentLoaded = () => {
      probe.dcl = snapshot();
      requestAnimationFrame(() => {
        probe.firstFrame = snapshot();
      });
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", onDomContentLoaded, {
        once: true,
      });
    } else {
      onDomContentLoaded();
    }
  });
}

function assertThemeSnapshot(
  snapshot: ThemeSnapshot | null,
  expectedTheme: "dark" | "light",
  stage: string,
): void {
  expect(snapshot, `${stage} snapshot should be captured`).not.toBeNull();
  if (!snapshot) return;

  if (expectedTheme === "dark") {
    expect(snapshot.className, `${stage} html.className`).toMatch(/\bdark\b/);
    expect(snapshot.className, `${stage} html.className`).not.toMatch(
      /\blight\b/,
    );
    expect(snapshot.colorScheme, `${stage} color-scheme`).toBe("dark");
  } else {
    expect(snapshot.className, `${stage} html.className`).toMatch(/\blight\b/);
    expect(snapshot.className, `${stage} html.className`).not.toMatch(
      /\bdark\b/,
    );
    expect(snapshot.colorScheme, `${stage} color-scheme`).toBe("light");
  }
}

for (const route of ROUTES) {
  test.describe(`404 pre-paint theme on ${route.path} (${route.kind})`, () => {
    for (const viewport of VIEWPORTS) {
      for (const themeCase of THEME_CASES) {
        test(`${viewport.label} — ${themeCase.label}`, async ({
          browser,
          baseURL,
        }) => {
          const origin = new URL(baseURL ?? "http://localhost:3000").origin;
          const context = await browser.newContext({
            colorScheme: themeCase.colorScheme,
            viewport: { width: viewport.width, height: viewport.height },
            ...(themeCase.savedTheme
              ? {
                  storageState: {
                    cookies: [],
                    origins: [
                      {
                        origin,
                        localStorage: [
                          { name: "theme", value: themeCase.savedTheme },
                        ],
                      },
                    ],
                  },
                }
              : {}),
          });

          const page = await context.newPage();
          const consoleMessages: string[] = [];
          page.on("console", (message) => consoleMessages.push(message.text()));

          await installPrePaintProbe(page);

          const response = await page.goto(route.path);
          expect(response?.status()).toBe(404);

          await expect(page.locator("h1")).toBeVisible();
          await page.waitForFunction(() =>
            Boolean(
              (window as unknown as { __icr254Probe?: PrePaintProbe })
                .__icr254Probe?.firstFrame,
            ),
          );

          const result = await page.evaluate(() => {
            const probe = (
              window as unknown as { __icr254Probe: PrePaintProbe }
            ).__icr254Probe;
            return {
              probe,
              finalLang: document.documentElement.lang,
              finalClassName: document.documentElement.className,
              finalColorScheme: document.documentElement.style.colorScheme,
            };
          });

          assertThemeSnapshot(
            result.probe.dcl,
            themeCase.expectedTheme,
            "DOMContentLoaded",
          );
          assertThemeSnapshot(
            result.probe.firstFrame,
            themeCase.expectedTheme,
            "first requestAnimationFrame",
          );
          assertThemeSnapshot(
            {
              className: result.finalClassName,
              colorScheme: result.finalColorScheme,
            },
            themeCase.expectedTheme,
            "post-hydration",
          );

          // Every observed class mutation on <html> must match the expected theme
          // with zero empty or opposite-theme frames.
          expect(result.probe.classHistory.length).toBeGreaterThan(0);
          for (const observedClass of result.probe.classHistory) {
            if (themeCase.expectedTheme === "dark") {
              expect(observedClass).toMatch(/\bdark\b/);
              expect(observedClass).not.toMatch(/\blight\b/);
            } else {
              expect(observedClass).toMatch(/\blight\b/);
              expect(observedClass).not.toMatch(/\bdark\b/);
            }
          }

          expect(result.finalLang).toBe(route.locale);
          expect(
            consoleMessages.filter((text) => /hydrat/i.test(text)),
          ).toEqual([]);

          await context.close();
        });
      }
    }
  });
}
