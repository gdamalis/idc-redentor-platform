/**
 * ICR-125: Anonymous browser smoke checks for the admin PWA shell (`e2eAdmin`
 * Playwright project).
 *
 * Verifies rendered `<head>` PWA/iOS metadata, Chromium CDP installability
 * (`Page.getAppManifest` + `Page.getInstallabilityErrors`), clean `/sw.js`
 * registration with zero console/CSP errors, bilingual offline fallback
 * rendering + retry button recovery, and the Cache Storage PII invariant.
 */

import { expect, test } from "@playwright/test";

test.describe("admin PWA shell smoke", () => {
  test("renders manifest link, viewport-fit=cover, theme-color, and iOS standalone tags on es-AR and en-US login", async ({
    page,
  }) => {
    for (const locale of ["es-AR", "en-US"] as const) {
      const res = await page.goto(`/${locale}/login`);
      expect(res?.status()).toBe(200);

      await expect(
        page.locator('head link[rel="manifest"][href="/manifest.webmanifest"]'),
      ).toHaveCount(1);

      const viewportContent = await page
        .locator('head meta[name="viewport"]')
        .getAttribute("content");
      expect(viewportContent).toContain("viewport-fit=cover");

      await expect(
        page.locator(
          'head meta[name="theme-color"][media="(prefers-color-scheme: light)"][content="#0059b3"]',
        ),
      ).toHaveCount(1);
      await expect(
        page.locator(
          'head meta[name="theme-color"][media="(prefers-color-scheme: dark)"][content="#0f172a"]',
        ),
      ).toHaveCount(1);

      await expect(
        page.locator(
          'head meta[name="apple-mobile-web-app-capable"][content="yes"]',
        ),
      ).toHaveCount(1);
      await expect(
        page.locator(
          'head meta[name="apple-mobile-web-app-title"][content="IDCR Admin"]',
        ),
      ).toHaveCount(1);
      await expect(
        page.locator(
          'head link[rel="apple-touch-icon"][href="/assets/img/apple-touch-icon.png"]',
        ),
      ).toHaveCount(1);
    }
  });

  test("passes Chromium CDP installability, registers /sw.js cleanly, serves bilingual offline fallback, and preserves PII-safe Cache Storage", async ({
    page,
    context,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    await page.goto("/es-AR/login");

    // Wait for /sw.js to register and activate cleanly.
    const swScriptUrl = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return reg.active?.scriptURL ?? null;
    });
    expect(swScriptUrl).toBeTruthy();
    expect(new URL(swScriptUrl!).pathname).toBe("/sw.js");

    // Reload once so the active SW controls the page and verify zero console/CSP errors.
    await page.reload();
    const isControlled = await page.evaluate(
      () => navigator.serviceWorker.controller !== null,
    );
    expect(isControlled).toBe(true);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    // Chromium CDP PWA installability check (replaces removed Lighthouse 12+ PWA audit).
    const cdp = await context.newCDPSession(page);
    const appManifest = await cdp.send("Page.getAppManifest");
    expect(appManifest.url).toBeTruthy();
    expect(new URL(appManifest.url).pathname).toBe("/manifest.webmanifest");
    expect(appManifest.errors).toEqual([]);

    const installability = await cdp.send("Page.getInstallabilityErrors");
    expect(installability.installabilityErrors).toEqual([]);

    // Verify PII-safe Cache Storage contents before going offline.
    const cacheInventory = await page.evaluate(async () => {
      const names = await caches.keys();
      const summary: Record<
        string,
        Array<{ pathname: string; search: string; contentType: string }>
      > = {};
      for (const name of names) {
        const cache = await caches.open(name);
        const requests = await cache.keys();
        summary[name] = await Promise.all(
          requests.map(async (req) => {
            const url = new URL(req.url);
            const res = await cache.match(req);
            return {
              pathname: url.pathname,
              search: url.search,
              contentType: res?.headers.get("content-type") ?? "",
            };
          }),
        );
      }
      return summary;
    });

    expect(cacheInventory["idcr-admin-precache-v1"]).toBeDefined();
    const precachePaths = cacheInventory["idcr-admin-precache-v1"]
      .map((entry) => entry.pathname)
      .sort();
    expect(precachePaths).toEqual([
      "/assets/img/apple-touch-icon.png",
      "/assets/img/icon-192-maskable.png",
      "/assets/img/icon-192.png",
      "/assets/img/icon-512-maskable.png",
      "/assets/img/icon-512.png",
      "/offline-retry.js",
      "/offline/en-US",
      "/offline/es-AR",
    ]);

    for (const entry of cacheInventory["idcr-admin-runtime-v1"] ?? []) {
      const isStaticAsset =
        entry.pathname.startsWith("/_next/static/") ||
        entry.pathname.startsWith("/assets/");
      expect(
        isStaticAsset,
        `unexpected runtime cache entry ${entry.pathname}`,
      ).toBe(true);
      expect(entry.pathname.startsWith("/api")).toBe(false);
      expect(entry.search).not.toContain("_rsc");
      expect(entry.contentType.toLowerCase()).not.toContain("text/html");
      expect(entry.contentType.toLowerCase()).not.toContain("text/x-component");
    }

    // Go offline and verify bilingual fallback rendering in es-AR and en-US.
    await context.setOffline(true);

    await page.goto("/es-AR/people");
    await expect(
      page.getByRole("heading", { level: 1, name: "Sin conexión a internet" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Reintentar" }),
    ).toBeVisible();

    await page.goto("/en-US/roles");
    await expect(
      page.getByRole("heading", { level: 1, name: "No internet connection" }),
    ).toBeVisible();
    const retryButton = page.getByRole("button", { name: "Try again" });
    await expect(retryButton).toBeVisible();

    // Go back online and verify clicking #offline-retry reloads cleanly via /offline-retry.js.
    await context.setOffline(false);
    await Promise.all([
      page.waitForURL(/\/en-US\/login(?:\?|$)/),
      retryButton.click(),
    ]);
    await expect(
      page.getByRole("heading", { level: 1, name: "Sign in" }),
    ).toBeVisible();
  });
});
