import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const intlMiddlewareMock = vi.hoisted(() => vi.fn());
const createMiddlewareMock = vi.hoisted(() => vi.fn(() => intlMiddlewareMock));
const applyDraftResponseHeadersMock = vi.hoisted(() =>
  vi.fn((_request: NextRequest, response: NextResponse) => response),
);

vi.mock("next-intl/middleware", () => ({
  default: createMiddlewareMock,
}));

vi.mock("./i18n/routing", () => ({
  routing: { locales: ["es-AR", "en-US"], defaultLocale: "es-AR" },
}));

vi.mock("./lib/draft-headers", () => ({
  applyDraftResponseHeaders: applyDraftResponseHeadersMock,
}));

import { config, isSafeAssetPath, proxy } from "./proxy";
import { PATHNAME_HEADER } from "./lib/route-not-found";

const makeRequest = (
  path: string,
  method = "GET",
  headers?: Record<string, string>,
) => new NextRequest(`http://localhost:3000${path}`, { method, headers });

beforeEach(() => {
  vi.clearAllMocks();
  intlMiddlewareMock.mockReturnValue(
    NextResponse.redirect("http://localhost:3000/es-AR"),
  );
  applyDraftResponseHeadersMock.mockImplementation(
    (_request: NextRequest, response: NextResponse) => response,
  );
});

describe("proxy", () => {
  it("bypasses intl middleware and draft headers for /manifest.webmanifest without locale redirect", () => {
    const response = proxy(makeRequest("/manifest.webmanifest"));

    expect(intlMiddlewareMock).not.toHaveBeenCalled();
    expect(applyDraftResponseHeadersMock).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it.each([
    "/assets/img/icon-192.png",
    "/assets/img/icon-512.png",
    "/assets/img/icon-192-maskable.png",
    "/assets/img/icon-512-maskable.png",
    "/assets/img/apple-touch-icon.png",
    "/favicon.ico",
    "/assets/svg/logo.svg",
    "/styles/theme.css",
    "/scripts/app.js",
    "/fonts/outfit.woff2",
    "/robots.txt",
    "/sitemap.xml",
  ])("bypasses intl middleware for static asset path %s", (path) => {
    const response = proxy(makeRequest(path));

    expect(intlMiddlewareMock).not.toHaveBeenCalled();
    expect(applyDraftResponseHeadersMock).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("short-circuits OPTIONS preflight requests with 200", () => {
    const response = proxy(makeRequest("/", "OPTIONS"));

    expect(intlMiddlewareMock).not.toHaveBeenCalled();
    expect(applyDraftResponseHeadersMock).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
  });

  it.each(["/", "/es-AR", "/en-US/community", "/es-AR/blog/post-slug"])(
    "delegates application route %s to intl middleware and applies draft headers",
    (path) => {
      const request = makeRequest(path);
      const intlResponse = NextResponse.redirect(
        `http://localhost:3000/es-AR${path === "/" ? "" : path}`,
      );
      intlMiddlewareMock.mockReturnValueOnce(intlResponse);

      const response = proxy(request);

      expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
      expect(intlMiddlewareMock).toHaveBeenCalledWith(request);
      expect(request.headers.get(PATHNAME_HEADER)).toBe(path);
      expect(applyDraftResponseHeadersMock).toHaveBeenCalledTimes(1);
      expect(applyDraftResponseHeadersMock).toHaveBeenCalledWith(
        request,
        intlResponse,
      );
      expect(response).toBe(intlResponse);
    },
  );

  it("overwrites any client-supplied x-idcr-pathname header with the true request pathname", () => {
    const request = makeRequest("/es-AR/blog/missing-post", "GET", {
      [PATHNAME_HEADER]: "/es-AR/blog",
    });
    intlMiddlewareMock.mockReturnValueOnce(NextResponse.next());

    proxy(request);

    expect(request.headers.get(PATHNAME_HEADER)).toBe(
      "/es-AR/blog/missing-post",
    );
  });
});

describe("proxy matcher", () => {
  // Next.js anchors the matcher source to the whole path.
  const matcher = new RegExp(`^${config.matcher[0]}$`);

  it.each(["/design-system", "/design-system/x"])(
    "skips the locale-less catalog route %s",
    (path) => {
      expect(matcher.test(path)).toBe(false);
    },
  );

  it.each(["/", "/es-AR", "/es-AR/blog", "/es-AR/design-system"])(
    "still matches application route %s",
    (path) => {
      expect(matcher.test(path)).toBe(true);
    },
  );
});

describe("isSafeAssetPath", () => {
  it("allows /manifest.webmanifest", () => {
    expect(isSafeAssetPath("/manifest.webmanifest")).toBe(true);
  });

  it("allows PWA icon paths and existing static asset extensions", () => {
    for (const path of [
      "/assets/img/icon-192.png",
      "/assets/img/icon-512.png",
      "/assets/img/icon-192-maskable.png",
      "/assets/img/icon-512-maskable.png",
      "/assets/img/apple-touch-icon.png",
      "/favicon.ico",
      "/a/b.webp",
      "/x.css",
      "/y.js",
      "/data.json",
      "/z.woff2",
    ]) {
      expect(isSafeAssetPath(path)).toBe(true);
    }
  });

  it("matches extensions case-insensitively", () => {
    expect(isSafeAssetPath("/MANIFEST.WEBMANIFEST")).toBe(true);
    expect(isSafeAssetPath("/LOGO.PNG")).toBe(true);
  });

  it("rejects normal application routes", () => {
    for (const path of [
      "/",
      "/es-AR",
      "/en-US/community",
      "/es-AR/blog/post-slug",
    ]) {
      expect(isSafeAssetPath(path)).toBe(false);
    }
  });

  it("rejects extensionless paths and paths with mid-path dots", () => {
    for (const path of [
      "png",
      "webmanifest",
      "/png",
      "/webmanifest",
      "/v1.0/community",
      "/assets.png/not-an-asset",
      "/foo.webmanifest/bar",
    ]) {
      expect(isSafeAssetPath(path)).toBe(false);
    }
  });
});
