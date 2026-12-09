# ICR-22: Add a web app manifest + icon set so the site is installable (PWA baseline)

## Acceptance criteria reading

1. **AC1 — `GET /manifest.webmanifest` returns HTTP 200 with required PWA manifest JSON:**
   Add `apps/web/src/app/manifest.ts` exporting `default function manifest(): MetadataRoute.Manifest` at the App Router root (alongside `robots.ts` and `sitemap.ts`). Next.js serves it at `/manifest.webmanifest` with HTTP 200 and automatically emits `<link rel="manifest" href="/manifest.webmanifest">` in `<head>` across both locales. The JSON payload declares:
   - `name`: `"Iglesia de Cristo Redentor"`
   - `short_name`: `"IDC Redentor"`
   - `description`: `"Iglesia de Cristo Redentor - Comunidad cristiana reformada en Buenos Aires."`
   - `start_url`: `"/"`
   - `display`: `"standalone"`
   - `background_color`: `"#f9fafb"` (light `--background` token from `@idcr/ui/tokens.css`)
   - `theme_color`: `"#0059b3"` (light `--primary` token from `@idcr/ui/tokens.css`)
   - `icons`: four PNG entries (separate `purpose: "any"` and `purpose: "maskable"` entries for `192x192` and `512x512`).

2. **AC2 — `apps/web/src/proxy.ts` bypasses `/manifest.webmanifest` without locale rewriting, with unit tests:**
   Add `"webmanifest"` to the static-asset extension allowlist in `apps/web/src/proxy.ts`, extracting `SAFE_ASSET_EXTENSIONS` and a pure exported helper `isSafeAssetPath(pathname: string): boolean` (mirroring `apps/admin/src/proxy.ts`). Requests for `/manifest.webmanifest` and icon PNGs return `NextResponse.next()` without invoking `intlMiddleware` or `applyDraftResponseHeaders`, while non-asset routes continue to delegate to `intlMiddleware` + `applyDraftResponseHeaders` and `OPTIONS` keeps returning 200. Cover this with unit tests in `apps/web/src/proxy.test.ts`.

3. **AC3 — Complete branded PNG icon set resolving HTTP 200, with `apple-touch-icon` in `<head>`:**
   Reuse the verified light-background branded icon set landed in `apps/admin/public/assets/img/` by ICR-125/ICR-126 by copying the five PNG files into `apps/web/public/assets/img/`:
   - `icon-192.png` (192×192, `any`)
   - `icon-512.png` (512×512, `any`)
   - `icon-192-maskable.png` (192×192, `maskable` with safe-area padding)
   - `icon-512-maskable.png` (512×512, `maskable` with safe-area padding)
   - `apple-touch-icon.png` (180×180, linked via `metadata.icons.apple` in `<head>`)

   All five files resolve HTTP 200 directly from `apps/web/public/assets/img/` with zero locale redirects.

4. **AC4 — `apps/web/src/app/[locale]/layout.tsx` configures `viewport.themeColor`, `metadata.appleWebApp`, and `metadata.icons.apple` with no Next.js deprecation warnings:**
   Export `viewport: Viewport` from `apps/web/src/app/[locale]/layout.tsx` setting `width: "device-width"`, `initialScale: 1`, and media-aware `themeColor` (`#0059b3` for light, `#0f172a` for dark — matching `@idcr/ui/tokens.css`), never putting `themeColor` inside `metadata`. Add `appleWebApp: { capable: true, title: "IDC Redentor", statusBarStyle: "default" }`, `icons.apple` pointing to `/assets/img/apple-touch-icon.png` (`180x180`, `image/png`), and `other: { "apple-mobile-web-app-capable": "yes" }` (preserving iOS Safari standalone mode on Next.js 16.2.11, which emits only `mobile-web-app-capable` from `appleWebApp.capable`). Preserve existing `metadataBase`, `title`, `description`, `openGraph`, and `twitter` exports intact.

5. **AC5 — Unit tests in `apps/web/src/app/manifest.test.ts` (plus layout metadata tests):**
   `apps/web/src/app/manifest.test.ts` verifies all required manifest fields (`name`, `short_name`, `description`, `start_url`, `display`), exact icon entries (`src`, `sizes`, `type`, `purpose`), on-disk PNG existence plus binary PNG signature and IHDR pixel dimensions for every icon, and the `#0059b3` / `#f9fafb` brand tokens. Alongside it, `apps/web/src/app/[locale]/layout.metadata.test.ts` (mirroring `apps/admin`) verifies `viewport`, `metadata.appleWebApp`, `metadata.other["apple-mobile-web-app-capable"]`, `metadata.icons.apple`, and the on-disk `apple-touch-icon.png` signature and 180×180 IHDR dimensions.

6. **AC6 — Zero CSP console violations on both `es-AR` and `en-US`; `securityHeaders.js` untouched unless required:**
   In `apps/web/config/securityHeaders.js`, `default-src 'self'` already permits same-origin `/manifest.webmanifest` (`manifest-src` falls back to `default-src`) and `img-src 'self' ...` already permits same-origin `/assets/img/*.png`. Do not touch `apps/web/config/securityHeaders.js` unless live browser verification surfaces a real CSP violation on `es-AR` or `en-US` pages.

7. **AC7 — Full local verification stack passes:**
   `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` all pass cleanly, with zero Next.js metadata deprecation warnings during the build.

### Out of scope

- Service worker / offline caching (deferred — must respect `revalidateTag("site-content")` and would expand `worker-src` CSP surface).
- Push notifications, background sync, or custom install-prompt UI.
- Rebranding or creating new logo artwork.

## Files to add or change, and tests

### Production files

- **`apps/web/public/assets/img/icon-192.png`** (add) — 192×192 light-background branded PNG copied from `apps/admin/public/assets/img/icon-192.png`.
- **`apps/web/public/assets/img/icon-512.png`** (add) — 512×512 light-background branded PNG copied from `apps/admin/public/assets/img/icon-512.png`.
- **`apps/web/public/assets/img/icon-192-maskable.png`** (add) — 192×192 maskable PNG with safe-area padding copied from `apps/admin/public/assets/img/icon-192-maskable.png`.
- **`apps/web/public/assets/img/icon-512-maskable.png`** (add) — 512×512 maskable PNG with safe-area padding copied from `apps/admin/public/assets/img/icon-512-maskable.png`.
- **`apps/web/public/assets/img/apple-touch-icon.png`** (add) — 180×180 iOS home-screen PNG copied from `apps/admin/public/assets/img/apple-touch-icon.png`.
- **`apps/web/src/app/manifest.ts`** (add) — Next.js `MetadataRoute.Manifest` route returning church name/short_name/description, `start_url: "/"`, `display: "standalone"`, `background_color: "#f9fafb"`, `theme_color: "#0059b3"`, and the 4 `any`/`maskable` PNG icons.
- **`apps/web/src/proxy.ts`** (change) — Extract `SAFE_ASSET_EXTENSIONS` (including `"webmanifest"`) and exported pure helper `isSafeAssetPath(pathname: string): boolean` guarding against extensionless paths, and call `if (isSafeAssetPath(pathname)) return NextResponse.next();` before `intlMiddleware`. Keep `OPTIONS` handling, `applyDraftResponseHeaders`, and `config.matcher` unchanged.
- **`apps/web/src/app/[locale]/layout.tsx`** (change) — Import `type { Metadata, Viewport } from "next"`, export `viewport` (`width: "device-width"`, `initialScale: 1`, light `#0059b3` / dark `#0f172a` `themeColor`), and extend `metadata` with `appleWebApp`, `icons.apple`, and `other["apple-mobile-web-app-capable"]`.
- **`.changeset/icr-22-web-pwa-manifest.md`** (add) — `minor` bump for `@idcr/web` (`feat` commit type per `docs/architecture/versioning.md`).

### Tests (and how each fails on the old code)

- **`apps/web/src/app/manifest.test.ts`** (add) — Imports `manifest` from `./manifest` and verifies required fields (`name`, `short_name`, `description`, `start_url`, `display`), the exact 4-icon list (`any` + `maskable` for 192 and 512), on-disk existence + PNG signature + IHDR dimensions for each icon under `apps/web/public/`, and brand tokens (`#0059b3`, `#f9fafb`).
  - _Fails on old code:_ `apps/web/src/app/manifest.ts` does not exist on the old codebase, so importing `./manifest` fails immediately (and the icon PNGs do not exist under `apps/web/public/assets/img/`).
- **`apps/web/src/proxy.test.ts`** (add) — Mocks `next-intl/middleware`, `./i18n/routing`, and `./lib/draft-headers`; tests `proxy()` and `isSafeAssetPath()` for `/manifest.webmanifest` (no locale redirect, `intlMiddleware` and `applyDraftResponseHeaders` not called), PWA icon paths (`/assets/img/icon-{192,512}{,-maskable}.png`, `/assets/img/apple-touch-icon.png`), existing static assets, `OPTIONS` preflight, case-insensitivity, non-asset application routes (`/`, `/es-AR`, `/en-US/community`, `/es-AR/blog/post-slug`), and extensionless / mid-path dot guards.
  - _Fails on old code:_ Old `apps/web/src/proxy.ts` does not include `"webmanifest"` in `safeExtensions` and does not export `isSafeAssetPath`, so `proxy(makeRequest("/manifest.webmanifest"))` delegates to `intlMiddleware` (returning a locale redirect) and `isSafeAssetPath` is `undefined`.
- **`apps/web/src/app/[locale]/layout.metadata.test.ts`** (add) — Mocks non-metadata imports of `apps/web/src/app/[locale]/layout.tsx` (fonts, `@src/i18n/routing`, `next-intl`, `next-intl/server`, `next/navigation`, `next/script`, `next-themes`, `@vercel/analytics/react`, `@vercel/speed-insights/next`, `@next/third-parties/google`, `@lib/content/*`, `@lib/metadata`, `@src/lib/draft-headers`, and layout UI components) and verifies: (a) `viewport` export (`width`, `initialScale`, light/dark `themeColor`) and absence of deprecated `metadata.themeColor`, (b) `metadata.appleWebApp` and `metadata.other["apple-mobile-web-app-capable"]`, (c) `metadata.icons.apple` plus on-disk `apple-touch-icon.png` PNG signature and 180×180 IHDR dimensions, and (d) preserved existing `title`/`description`/`openGraph`/`twitter` metadata.
  - _Fails on old code:_ Old `apps/web/src/app/[locale]/layout.tsx` exports no `viewport`, defines no `metadata.appleWebApp`, `metadata.icons`, or `metadata.other`, and `apps/web/public/assets/img/apple-touch-icon.png` does not exist on disk.

## Assumptions

- **Fixed default-locale (`es-AR`) strings in `manifest.ts`:** `name: "Iglesia de Cristo Redentor"`, `short_name: "IDC Redentor"`, and `description: "Iglesia de Cristo Redentor - Comunidad cristiana reformada en Buenos Aires."` use the default locale (`es-AR`) because `src/app/manifest.ts` sits above `[locale]` and browsers fetch `/manifest.webmanifest` without locale context. Settled by `apps/admin/src/app/manifest.ts:3-6`, `apps/web/src/app/[locale]/layout.tsx:59-64`, `apps/web/public/locales/es-AR.json:95`, and `CLAUDE.md:5`.
- **Reuse all five PNGs from `apps/admin/public/assets/img/` (including `icon-192-maskable.png`):** Copy all five verified PNGs (`icon-192.png`, `icon-512.png`, `icon-192-maskable.png`, `icon-512-maskable.png`, `apple-touch-icon.png`) into `apps/web/public/assets/img/` rather than sharing bytes from `packages/ui`. Settled by the owner standing answer for ICR-22 ("reuse the icon set and manifest/layout test pattern landed in apps/admin by ICR-125/ICR-126") and `docs/architecture/monorepo-packages.md` (each Vercel app holds its own `public/assets/img/` bytes because Vercel builds from each app's Root Directory).
- **Omit `viewportFit: "cover"` on `apps/web`:** `export const viewport` sets `width: "device-width"`, `initialScale: 1`, and light/dark `themeColor`, omitting `viewportFit: "cover"`. Unlike `apps/admin` (which added `viewportFit: "cover"` for its fixed bottom tab bar with `env(safe-area-inset-*)`), `apps/web` has no `safe-area-inset-*` CSS rules, so omitting `viewportFit: "cover"` avoids clipping full-bleed content under notched iOS viewports while satisfying AC4. Settled by `apps/web/src/` grep (zero `safe-area-inset` rules) and `apps/web/src/app/[locale]/layout.tsx`.
- **Explicit `other["apple-mobile-web-app-capable"]: "yes"` alongside `metadata.appleWebApp`:** `apps/web` runs Next.js `^16.2.11`, which renders only `mobile-web-app-capable` from `appleWebApp.capable`. Including `other: { "apple-mobile-web-app-capable": "yes" }` preserves iOS Safari standalone mode identically to `apps/admin`. Settled by `apps/web/package.json:42` and `apps/admin/src/app/[locale]/layout.tsx:58-62`.
- **No `apps/web/config/securityHeaders.js` edit:** `default-src 'self'` and `img-src 'self' ...` already permit same-origin `/manifest.webmanifest` and `/assets/img/*.png`. Settled by AC6 and `apps/web/config/securityHeaders.js:2,11-12`.
- **Include a `@idcr/web` `minor` changeset file:** `commitType` is `feat` and `@idcr/web` ships a user-facing feature, so `.changeset/icr-22-web-pwa-manifest.md` bumps `@idcr/web` by `minor`. Settled by `docs/architecture/versioning.md:53-77`.
- **No committed Playwright e2e spec file:** Live HTTP/browser checks for `/manifest.webmanifest`, icon URLs, `<head>` tags, and zero CSP console errors run during preview/staging QA rather than a committed `apps/web/e2e/` spec. Settled by `CLAUDE.md:28,163` and `yoke.config.json:405`.

## Documents to update

- **`docs/architecture/i18n.md`** (§ Middleware: `src/proxy.ts`, lines 78–95) — Add `webmanifest` to the documented static-asset bypass extension list and update the `proxy.ts` summary/snippet to reflect `isSafeAssetPath`.
- **`docs/architecture/seo-and-metadata.md`** (§ Current state vs. roadmap, line 83, plus a concise PWA baseline note) — Document `src/app/manifest.ts` (`/manifest.webmanifest`), the branded PNG icon set in `public/assets/img/`, and `viewport.themeColor` / `metadata.appleWebApp` / `apple-touch-icon` in `src/app/[locale]/layout.tsx` (noting service worker / offline caching remains deferred).

## Production steps

### At release time

None.

### Not at release time

None.
