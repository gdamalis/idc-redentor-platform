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

export function proxy(request: NextRequest) {
  // Handle CORS preflight requests
  if (request.method === "OPTIONS") {
    return new NextResponse(null, { status: 200 });
  }

  // Skip middleware for safe asset extensions
  if (isSafeAssetPath(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  // Overwrite any client-supplied pathname header so LocaleLayout can guard
  // dynamic/unbuilt routes before [locale]/loading.tsx's Suspense boundary starts streaming.
  request.headers.set(PATHNAME_HEADER, request.nextUrl.pathname);

  const response = intlMiddleware(request);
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
