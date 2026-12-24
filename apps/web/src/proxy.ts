import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { applyDraftResponseHeaders } from "./lib/draft-headers";
import { PATHNAME_HEADER } from "./lib/route-not-found";

const intlMiddleware = createMiddleware(routing);

// `webmanifest` MUST stay in this list: the matcher below catches
// `/manifest.webmanifest`, and without a bypass browsers fetching the manifest
// get locale-rewritten/redirected instead of receiving the manifest directly.
const SAFE_ASSET_EXTENSIONS = [
  "ico",
  "png",
  "jpg",
  "jpeg",
  "gif",
  "svg",
  "webp",
  "css",
  "js",
  "json",
  "webmanifest",
  "xml",
  "txt",
  "woff",
  "woff2",
  "ttf",
  "eot",
] as const;

export function isSafeAssetPath(pathname: string): boolean {
  const extension = pathname.split(".").pop()?.toLowerCase();
  if (!extension || extension === pathname.toLowerCase()) {
    return false;
  }
  return (SAFE_ASSET_EXTENSIONS as readonly string[]).includes(extension);
}

const MIDDLEWARE_NEXT_HEADER = "x-middleware-next";
const MIDDLEWARE_REWRITE_HEADER = "x-middleware-rewrite";
const MIDDLEWARE_OVERRIDE_HEADERS = "x-middleware-override-headers";
const MIDDLEWARE_REQUEST_PREFIX = "x-middleware-request-";

function ensurePathnameOverride(
  response: NextResponse,
  requestHeaders: Headers,
  pathname: string,
): NextResponse {
  const isPassThrough =
    response.headers.get(MIDDLEWARE_NEXT_HEADER) === "1" ||
    response.headers.has(MIDDLEWARE_REWRITE_HEADER);

  if (!isPassThrough) {
    return response;
  }

  const existingOverride = response.headers.get(MIDDLEWARE_OVERRIDE_HEADERS);
  const overrideKeys = (existingOverride ?? "")
    .split(",")
    .map((key) => key.trim().toLowerCase())
    .filter(Boolean);

  if (overrideKeys.length === 0) {
    // Mirrors NextResponse.next({ request: { headers } }): Next.js strips any
    // incoming header missing from x-middleware-override-headers, so copy every
    // header from requestHeaders (which already holds the overwritten pathname).
    const keys: string[] = [];
    for (const [key, value] of requestHeaders) {
      response.headers.set(`${MIDDLEWARE_REQUEST_PREFIX}${key}`, value);
      keys.push(key);
    }
    response.headers.set(MIDDLEWARE_OVERRIDE_HEADERS, keys.join(","));
    return response;
  }

  if (!overrideKeys.includes(PATHNAME_HEADER)) {
    overrideKeys.push(PATHNAME_HEADER);
    response.headers.set(MIDDLEWARE_OVERRIDE_HEADERS, overrideKeys.join(","));
  }
  response.headers.set(
    `${MIDDLEWARE_REQUEST_PREFIX}${PATHNAME_HEADER}`,
    pathname,
  );

  return response;
}

export function proxy(request: NextRequest) {
  // Handle CORS preflight requests
  if (request.method === "OPTIONS") {
    return new NextResponse(null, { status: 200 });
  }

  // Overwrite any client-supplied pathname header so LocaleLayout can guard
  // dynamic/unbuilt routes before [locale]/loading.tsx's Suspense boundary starts streaming.
  const pathname = request.nextUrl.pathname;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(PATHNAME_HEADER, pathname);

  // Skip middleware for safe asset extensions while still forwarding the overwritten
  // pathname override so missing locale-prefixed asset-like paths (e.g.
  // /es-AR/robots.txt, /es-AR/blog/missing.json) are validated by LocaleLayout.
  if (isSafeAssetPath(pathname)) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // Also update request.headers in place so next-intl's NextResponse.next/rewrite
  // copies the true pathname, and ensure pass-through responses still carry the
  // override when next-intl falls back to bare NextResponse.next() (e.g. URIError).
  request.headers.set(PATHNAME_HEADER, pathname);

  const response = ensurePathnameOverride(
    intlMiddleware(request),
    requestHeaders,
    pathname,
  );
  return applyDraftResponseHeaders(request, response);
}

export const config = {
  matcher: [
    // `monitoring` is the Sentry tunnelRoute (next.config.ts) — it must never be
    // locale-rewritten, or all browser-side error reporting silently 404s.
    // `design-system` is the internal live catalog (app/design-system): it has no locale.
    "/((?!_next|_vercel|api|trpc|monitoring|design-system).*)",
  ],
};
