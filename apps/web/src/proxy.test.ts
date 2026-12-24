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

const simulateIntlPassThrough = (req: NextRequest): NextResponse => {
  try {
    decodeURI(req.nextUrl.pathname);
  } catch {
    // Mirrors next-intl/middleware: catches URIError and returns bare NextResponse.next()
    return NextResponse.next();
  }
  const headers = new Headers(req.headers);
  headers.set("x-next-intl-locale", "es-AR");
  return NextResponse.next({ request: { headers } });
};

const getOverrideHeaders = (response: NextResponse): string[] =>
  (response.headers.get("x-middleware-override-headers") ?? "")
    .split(",")
    .map((header) => header.trim().toLowerCase())
    .filter(Boolean);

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

  it("sets x-middleware request header overrides for normal locale routes", () => {
    intlMiddlewareMock.mockImplementationOnce(simulateIntlPassThrough);

    const request = makeRequest("/es-AR/blog/existing-post", "GET", {
      cookie: "NEXT_LOCALE=es-AR",
    });

    const response = proxy(request);

    expect(response.headers.get("x-middleware-next")).toBe("1");
    const overrideHeaders = getOverrideHeaders(response);
    expect(overrideHeaders).toContain(PATHNAME_HEADER);
    expect(overrideHeaders).toContain("cookie");
    expect(overrideHeaders).toContain("x-next-intl-locale");
    expect(
      response.headers.get(`x-middleware-request-${PATHNAME_HEADER}`),
    ).toBe("/es-AR/blog/existing-post");
    expect(response.headers.get("x-middleware-request-cookie")).toBe(
      "NEXT_LOCALE=es-AR",
    );
  });

  it("overwrites any client-supplied x-idcr-pathname header with the true request pathname on pass-through responses", () => {
    intlMiddlewareMock.mockImplementationOnce(simulateIntlPassThrough);

    const request = makeRequest("/es-AR/blog/missing-post", "GET", {
      [PATHNAME_HEADER]: "/es-AR/blog",
      cookie: "theme=dark",
    });

    const response = proxy(request);

    expect(request.headers.get(PATHNAME_HEADER)).toBe(
      "/es-AR/blog/missing-post",
    );
    expect(response.headers.get("x-middleware-next")).toBe("1");
    const overrideHeaders = getOverrideHeaders(response);
    expect(overrideHeaders).toContain(PATHNAME_HEADER);
    expect(overrideHeaders).toContain("cookie");
    expect(
      response.headers.get(`x-middleware-request-${PATHNAME_HEADER}`),
    ).toBe("/es-AR/blog/missing-post");
    expect(response.headers.get("x-middleware-request-cookie")).toBe(
      "theme=dark",
    );
  });

  it.each([
    "/es-AR/robots.txt",
    "/es-AR/sitemap.xml",
    "/es-AR/blog/missing.json",
    "/en-US/predicas/missing.xml",
  ])(
    "forwards overwritten x-idcr-pathname override on safe-asset bypass path %s",
    (path) => {
      const request = makeRequest(path, "GET", {
        [PATHNAME_HEADER]: "/es-AR/blog",
        cookie: "theme=dark",
      });

      const response = proxy(request);

      expect(intlMiddlewareMock).not.toHaveBeenCalled();
      expect(applyDraftResponseHeadersMock).not.toHaveBeenCalled();
      expect(response.headers.get("x-middleware-next")).toBe("1");
      const overrideHeaders = getOverrideHeaders(response);
      expect(overrideHeaders).toContain(PATHNAME_HEADER);
      expect(overrideHeaders).toContain("cookie");
      expect(
        response.headers.get(`x-middleware-request-${PATHNAME_HEADER}`),
      ).toBe(path);
      expect(response.headers.get("x-middleware-request-cookie")).toBe(
        "theme=dark",
      );
    },
  );

  it("forwards overwritten x-idcr-pathname override when next-intl falls back to bare NextResponse.next() on malformed percent-encoding", () => {
    intlMiddlewareMock.mockImplementationOnce(simulateIntlPassThrough);

    const malformedPath = "/es-AR/blog/%E0%A4%A";
    const request = makeRequest(malformedPath, "GET", {
      [PATHNAME_HEADER]: "/es-AR/blog",
      cookie: "theme=dark",
    });

    const response = proxy(request);

    expect(intlMiddlewareMock).toHaveBeenCalledTimes(1);
    expect(applyDraftResponseHeadersMock).toHaveBeenCalledTimes(1);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    const overrideHeaders = getOverrideHeaders(response);
    expect(overrideHeaders).toContain(PATHNAME_HEADER);
    expect(overrideHeaders).toContain("cookie");
    expect(
      response.headers.get(`x-middleware-request-${PATHNAME_HEADER}`),
    ).toBe(malformedPath);
    expect(response.headers.get("x-middleware-request-cookie")).toBe(
      "theme=dark",
    );
  });

  it("appends x-idcr-pathname when intl middleware returns partial request-header overrides", () => {
    const partialHeaders = new Headers({ "x-next-intl-locale": "es-AR" });
    intlMiddlewareMock.mockReturnValueOnce(
      NextResponse.next({ request: { headers: partialHeaders } }),
    );

    const request = makeRequest("/es-AR/blog/missing-post", "GET", {
      [PATHNAME_HEADER]: "/es-AR/blog",
    });

    const response = proxy(request);

    const overrideHeaders = getOverrideHeaders(response);
    expect(overrideHeaders).toContain("x-next-intl-locale");
    expect(overrideHeaders).toContain(PATHNAME_HEADER);
    expect(
      response.headers.get(`x-middleware-request-${PATHNAME_HEADER}`),
    ).toBe("/es-AR/blog/missing-post");
    expect(
      response.headers.get("x-middleware-request-x-next-intl-locale"),
    ).toBe("es-AR");
  });

  it("preserves and ensures x-idcr-pathname override on rewrite responses", () => {
    const rewriteHeaders = new Headers({ "x-next-intl-locale": "es-AR" });
    intlMiddlewareMock.mockReturnValueOnce(
      NextResponse.rewrite("http://localhost:3000/es-AR/blog/missing-post", {
        request: { headers: rewriteHeaders },
      }),
    );

    const request = makeRequest("/es-AR/blog/missing-post/", "GET", {
      [PATHNAME_HEADER]: "/es-AR/blog",
    });

    const response = proxy(request);

    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://localhost:3000/es-AR/blog/missing-post",
    );
    const overrideHeaders = getOverrideHeaders(response);
    expect(overrideHeaders).toContain("x-next-intl-locale");
    expect(overrideHeaders).toContain(PATHNAME_HEADER);
    expect(
      response.headers.get(`x-middleware-request-${PATHNAME_HEADER}`),
    ).toBe("/es-AR/blog/missing-post/");
  });

  it("does not attach x-middleware override headers to redirect responses", () => {
    const redirectResponse = NextResponse.redirect(
      "http://localhost:3000/es-AR",
    );
    intlMiddlewareMock.mockReturnValueOnce(redirectResponse);

    const response = proxy(makeRequest("/"));

    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/es-AR",
    );
    expect(response.headers.get("x-middleware-override-headers")).toBeNull();
    expect(
      response.headers.get(`x-middleware-request-${PATHNAME_HEADER}`),
    ).toBeNull();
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
