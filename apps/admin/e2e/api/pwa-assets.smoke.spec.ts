/**
 * ICR-125: Anonymous HTTP smoke checks for the admin PWA assets, headers,
 * manifest, icons, service worker, and bilingual static offline fallback
 * routes (`apiAdmin` Playwright project).
 */

import { expect, test } from "@playwright/test";

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function readPngDimensions(bytes: Buffer): { width: number; height: number } {
  expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  expect(bytes.subarray(12, 16).toString("ascii")).toBe("IHDR");
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

interface ManifestBody {
  name: string;
  short_name: string;
  start_url: string;
  display: string;
  icons: ManifestIcon[];
}

test.describe("admin PWA assets and headers smoke", () => {
  test("GET /manifest.webmanifest serves 200 unauthenticated with any and maskable 192/512 PNG icons", async ({
    request,
  }) => {
    const res = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain(
      "application/manifest+json",
    );

    const body = (await res.json()) as ManifestBody;
    expect(body.display).toBe("standalone");
    expect(body.start_url).toBe("/");
    expect(body.icons).toEqual([
      {
        src: "/assets/img/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/assets/img/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/assets/img/icon-192-maskable.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/assets/img/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ]);

    for (const icon of body.icons) {
      const iconRes = await request.get(icon.src, { maxRedirects: 0 });
      expect(iconRes.status(), `icon ${icon.src}`).toBe(200);
      const [expectedW, expectedH] = icon.sizes.split("x").map(Number);
      const { width, height } = readPngDimensions(await iconRes.body());
      expect(width, `width of ${icon.src}`).toBe(expectedW);
      expect(height, `height of ${icon.src}`).toBe(expectedH);
    }
  });

  test("GET /assets/img/apple-touch-icon.png serves a 180x180 PNG unauthenticated", async ({
    request,
  }) => {
    const res = await request.get("/assets/img/apple-touch-icon.png", {
      maxRedirects: 0,
    });
    expect(res.status()).toBe(200);
    const { width, height } = readPngDimensions(await res.body());
    expect(width).toBe(180);
    expect(height).toBe(180);
  });

  test("GET /sw.js serves unauthenticated with strict no-cache and admin security headers", async ({
    request,
  }) => {
    const res = await request.get("/sw.js", { maxRedirects: 0 });
    expect(res.status()).toBe(200);

    const headers = res.headers();
    expect(headers["content-type"]).toBe(
      "application/javascript; charset=utf-8",
    );
    expect(headers["cache-control"]).toBe(
      "no-cache, no-store, must-revalidate",
    );
    expect(headers["service-worker-allowed"]).toBe("/");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(headers["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["content-security-policy"]).toContain("worker-src 'self'");
  });

  test("GET /offline/es-AR and /offline/en-US serve localized static HTML unauthenticated while unknown locales redirect", async ({
    request,
  }) => {
    const esRes = await request.get("/offline/es-AR", { maxRedirects: 0 });
    expect(esRes.status()).toBe(200);
    expect(esRes.headers()["content-type"]).toBe("text/html; charset=utf-8");
    expect(esRes.headers()["x-frame-options"]).toBe("DENY");
    expect(esRes.headers()["set-cookie"] ?? "").not.toContain("NEXT_LOCALE");
    const esHtml = await esRes.text();
    expect(esHtml).toContain('lang="es-AR"');
    expect(esHtml).toContain("Sin conexión a internet");
    expect(esHtml).toContain('src="/offline-retry.js"');

    const enRes = await request.get("/offline/en-US", { maxRedirects: 0 });
    expect(enRes.status()).toBe(200);
    expect(enRes.headers()["content-type"]).toBe("text/html; charset=utf-8");
    expect(enRes.headers()["set-cookie"] ?? "").not.toContain("NEXT_LOCALE");
    const enHtml = await enRes.text();
    expect(enHtml).toContain('lang="en-US"');
    expect(enHtml).toContain("No internet connection");

    for (const unknownPath of ["/offline", "/offline/fr-FR"]) {
      const unknownRes = await request.get(unknownPath, { maxRedirects: 0 });
      expect(unknownRes.status(), unknownPath).toBe(307);
      expect(unknownRes.headers()["location"]).toContain("/es-AR/login");
    }
  });
});
