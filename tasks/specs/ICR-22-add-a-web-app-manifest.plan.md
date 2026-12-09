# ICR-22 Implementation Plan

Spec: [`ICR-22-add-a-web-app-manifest.md`](./ICR-22-add-a-web-app-manifest.md)

> **Notes on repo conventions:**
>
> - `commitType` is `feat` and `apps/web` changes, so a `minor` changeset for `@idcr/web` is included before the first gate (`docs/architecture/versioning.md`).
> - `tasks/lessons.md` is gitignored (`.gitignore`); only record a local note there if a non-obvious pitfall surfaces during implementation, never stage it.
> - `apps/web/src/proxy.ts` is a sensitive path (`yoke.config.json:296`), so keep changes minimal, exact, and covered by unit tests before the first gate. Do not touch `apps/web/config/securityHeaders.js` unless live browser verification reveals a CSP violation.

## Checkpoint 1 — Add branded PWA/iOS icon set and web app manifest with tests (AC1, AC3, AC5)

- **Files touched:**
  - `apps/web/public/assets/img/icon-192.png` (new — copied from `apps/admin/public/assets/img/icon-192.png`)
  - `apps/web/public/assets/img/icon-512.png` (new — copied from `apps/admin/public/assets/img/icon-512.png`)
  - `apps/web/public/assets/img/icon-192-maskable.png` (new — copied from `apps/admin/public/assets/img/icon-192-maskable.png`)
  - `apps/web/public/assets/img/icon-512-maskable.png` (new — copied from `apps/admin/public/assets/img/icon-512-maskable.png`)
  - `apps/web/public/assets/img/apple-touch-icon.png` (new — copied from `apps/admin/public/assets/img/apple-touch-icon.png`)
  - `apps/web/src/app/manifest.ts` (new)
  - `apps/web/src/app/manifest.test.ts` (new)
- **Work:**
  1. Copy the five verified PNG icons byte-for-byte from `apps/admin/public/assets/img/` into `apps/web/public/assets/img/`.
  2. Create `apps/web/src/app/manifest.ts` exporting `default function manifest(): MetadataRoute.Manifest` with `name: "Iglesia de Cristo Redentor"`, `short_name: "IDC Redentor"`, `description: "Iglesia de Cristo Redentor - Comunidad cristiana reformada en Buenos Aires."`, `start_url: "/"`, `display: "standalone"`, `background_color: "#f9fafb"`, `theme_color: "#0059b3"`, and the four separate `any` / `maskable` 192×192 and 512×512 PNG icon entries.
  3. Create `apps/web/src/app/manifest.test.ts` (following `apps/admin/src/app/manifest.test.ts`) asserting required fields, exact icon entries, on-disk existence + PNG signature + IHDR dimensions matching declared `sizes`, and the `#0059b3` / `#f9fafb` brand tokens.
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/app/manifest.test.ts`
  - `pnpm lint`
  - `pnpm type-check`
- **Commit message:** `feat(ICR-22): add web app manifest and branded PWA icon set`

## Checkpoint 2 — Bypass locale proxy for `/manifest.webmanifest` with unit tests (AC2)

- **Files touched:**
  - `apps/web/src/proxy.ts`
  - `apps/web/src/proxy.test.ts` (new)
- **Work:**
  1. In `apps/web/src/proxy.ts`, replace the inline `safeExtensions` array with top-level `SAFE_ASSET_EXTENSIONS` (adding `"webmanifest"`) and an exported pure helper `isSafeAssetPath(pathname: string): boolean` mirroring `apps/admin/src/proxy.ts` (guarding against extensionless paths). Return `NextResponse.next()` when `isSafeAssetPath(pathname)` is `true`, leaving `OPTIONS` handling, `intlMiddleware`, `applyDraftResponseHeaders`, and `config.matcher` unchanged.
  2. Create `apps/web/src/proxy.test.ts` testing `proxy()` and `isSafeAssetPath()` for `/manifest.webmanifest`, all five PWA/iOS icon paths, existing static assets, `OPTIONS` preflight, case-insensitivity, normal localized/unlocalized app routes (confirming `intlMiddleware` and `applyDraftResponseHeaders` still run), and extensionless / mid-path dot paths.
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/proxy.test.ts`
  - `pnpm lint`
  - `pnpm type-check`
- **Commit message:** `feat(ICR-22): bypass locale proxy for webmanifest assets`

## Checkpoint 3 — Configure `viewport.themeColor`, `appleWebApp`, and `apple-touch-icon` in locale layout with metadata tests (AC3, AC4)

- **Files touched:**
  - `apps/web/src/app/[locale]/layout.tsx`
  - `apps/web/src/app/[locale]/layout.metadata.test.ts` (new)
- **Work:**
  1. In `apps/web/src/app/[locale]/layout.tsx`, import `type { Metadata, Viewport } from "next"`, export `viewport: Viewport` with `width: "device-width"`, `initialScale: 1`, and light (`#0059b3`) / dark (`#0f172a`) `themeColor`, and add `appleWebApp: { capable: true, title: "IDC Redentor", statusBarStyle: "default" }`, `icons: { apple: [{ url: "/assets/img/apple-touch-icon.png", sizes: "180x180", type: "image/png" }] }`, and `other: { "apple-mobile-web-app-capable": "yes" }` to `metadata` while preserving all existing metadata fields.
  2. Create `apps/web/src/app/[locale]/layout.metadata.test.ts` (mocking non-metadata module imports cleanly for Vitest) asserting the `viewport` export, absence of deprecated `metadata.themeColor`, `metadata.appleWebApp`, `metadata.other["apple-mobile-web-app-capable"]`, `metadata.icons.apple`, on-disk `apple-touch-icon.png` PNG signature + 180×180 IHDR dimensions, and preserved existing metadata.
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/app/[locale]/layout.metadata.test.ts`
  - `pnpm lint`
  - `pnpm type-check`
- **Commit message:** `feat(ICR-22): add viewport themeColor and Apple PWA metadata to locale layout`

## Checkpoint 4 — Update docs, add `@idcr/web` changeset, record any lessons, and run full local verification stack (AC7)

- **Files touched:**
  - `docs/architecture/i18n.md`
  - `docs/architecture/seo-and-metadata.md`
  - `.changeset/icr-22-web-pwa-manifest.md` (new)
  - (`tasks/lessons.md` — gitignored; update locally only if a non-obvious pitfall occurs, never stage)
- **Work:**
  1. Update `docs/architecture/i18n.md` (§ Middleware: `src/proxy.ts`) to include `webmanifest` in the static-asset bypass list and document `isSafeAssetPath`.
  2. Update `docs/architecture/seo-and-metadata.md` to document `src/app/manifest.ts` (`/manifest.webmanifest`), the branded PWA/iOS icons under `public/assets/img/`, and `viewport.themeColor` / `metadata.appleWebApp` in `src/app/[locale]/layout.tsx` (noting offline service worker remains out of scope).
  3. Add `.changeset/icr-22-web-pwa-manifest.md` with `"@idcr/web": minor` and a concise summary of ICR-22.
  4. Run the full local verification stack and inspect `pnpm build:local` output to confirm zero Next.js metadata deprecation warnings (e.g., `Unsupported metadata themeColor`).
- **Verification steps:**
  - `pnpm type-check`
  - `pnpm lint`
  - `pnpm test:local`
  - `pnpm build:local`
- **Commit message:** `docs(ICR-22): document web PWA baseline and add changeset`

## Checkpoint 5 — End-to-end / live browser verification (AC1, AC3, AC4, AC6)

- **Files touched:** None (executed against the PR's Vercel preview deployment `qa.env.preview` pre-merge and `qa.env.staging` post-merge; no committed Phase 1 Playwright specs).
- **Verification steps:**
  1. Fetch `/manifest.webmanifest` without following redirects → verify HTTP 200 (no locale redirect), JSON content type, and valid JSON containing `name`, `short_name`, `description`, `start_url: "/"`, `display: "standalone"`, `background_color: "#f9fafb"`, `theme_color: "#0059b3"`, and all 4 `icons`.
  2. Fetch `/assets/img/icon-192.png`, `/assets/img/icon-512.png`, `/assets/img/icon-192-maskable.png`, `/assets/img/icon-512-maskable.png`, and `/assets/img/apple-touch-icon.png` without following redirects → verify HTTP 200 and `image/png`.
  3. Open `/es-AR` and `/en-US` in a real browser; verify `<head>` emits `<link rel="manifest" href="/manifest.webmanifest">`, `<link rel="apple-touch-icon" ... href="/assets/img/apple-touch-icon.png">`, `<meta name="theme-color" ...>` (light `#0059b3` and dark `#0f172a`), `<meta name="mobile-web-app-capable" content="yes">`, `<meta name="apple-mobile-web-app-capable" content="yes">`, and `<meta name="apple-mobile-web-app-title" content="IDC Redentor">`, and that `<link rel="icon">` (`favicon.ico`) still resolves cleanly.
  4. Confirm zero CSP console violations on both `/es-AR` and `/en-US` when the browser fetches the manifest and icons (confirming `apps/web/config/securityHeaders.js` needs no modification; if a real violation surfaces, patch `securityHeaders.js` + `securityHeaders.test.ts` and re-verify Checkpoints 4–5).
  5. Confirm browser/Lighthouse manifest & installability checks report valid manifest and icons with no errors and no service worker registered.
- **Commit message:** None (verification-only checkpoint).
