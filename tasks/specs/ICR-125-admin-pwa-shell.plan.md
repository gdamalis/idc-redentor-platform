# ICR-125 — implementation plan

Spec: `tasks/specs/ICR-125-admin-pwa-shell.md`. Worktree `.claude/worktrees/ICR-125`, branch
`feat/ICR-125-complete-admin-pwa-shell-ios`. Targeted admin test command:
`pnpm --filter @idcr/admin test` (single run; never `test:watch`).

## Checkpoint 1 — Maskable 192/512 icons, 180×180 `apple-touch-icon`, manifest & layout metadata (AC1, AC2)

- **Files touched:**
  - `apps/admin/public/assets/img/icon-192-maskable.png` (new)
  - `apps/admin/public/assets/img/icon-512-maskable.png` (new)
  - `apps/admin/public/assets/img/apple-touch-icon.png` (new)
  - `apps/admin/src/app/manifest.ts`
  - `apps/admin/src/app/manifest.test.ts`
  - `apps/admin/src/app/[locale]/layout.tsx`
  - `apps/admin/src/app/[locale]/layout.metadata.test.ts` (new)
- **Steps (TDD):**
  1. Update `apps/admin/src/app/manifest.test.ts` and add `apps/admin/src/app/[locale]/layout.metadata.test.ts` (T1, T2) asserting both `any` and `maskable` 192×192 / 512×512 manifest entries, on-disk PNG signature + IHDR dimensions for all five icons (including 180×180 `apple-touch-icon.png`), `viewport.viewportFit === "cover"`, `viewport.themeColor`, `metadata.appleWebApp`, `metadata.other["apple-mobile-web-app-capable"] === "yes"`, and `metadata.icons.apple`. Watch them fail on the old code.
  2. Generate the three opaque `#f9fafb` PNGs from `apps/admin/public/assets/img/redentor_logo.png` using a temporary inline `node` + `playwright-core` Chromium render (not committed; `deviceScaleFactor: 1`, `omitBackground: false`):
     - `icon-192-maskable.png` (192×192, logo width ~115px / ~60% so diagonal stays well inside the 40%-radius circular safe zone).
     - `icon-512-maskable.png` (512×512, logo width ~307px / ~60%).
     - `apple-touch-icon.png` (180×180, logo width ~140px / ~78%, opaque `#f9fafb` background).
  3. Update `apps/admin/src/app/manifest.ts` to declare explicit `purpose: "any"` on `icon-192.png` / `icon-512.png`, add `icon-192-maskable.png` / `icon-512-maskable.png` with `purpose: "maskable"`, and update the docblock.
  4. Update `apps/admin/src/app/[locale]/layout.tsx` to export `viewport: Viewport` (`width: "device-width"`, `initialScale: 1`, `viewportFit: "cover"`, light/dark `themeColor`) and extend `metadata: Metadata` with `appleWebApp`, `icons.apple`, and `other: { "apple-mobile-web-app-capable": "yes" }`.
- **Verify:**
  - `pnpm --filter @idcr/admin test -- src/app/manifest.test.ts src/app/\[locale\]/layout.metadata.test.ts`
  - `pnpm --filter @idcr/admin type-check`
  - `pnpm --filter @idcr/admin lint`
- **Commit:** `feat(ICR-125): add maskable icons, apple-touch-icon, and iOS viewport metadata`

## Checkpoint 2 — Bilingual offline fallback HTML builder, static route handler, retry script & proxy bypass (AC4, AC6)

- **Files touched:**
  - `apps/admin/messages/es-AR.json`
  - `apps/admin/messages/en-US.json`
  - `apps/admin/public/offline-retry.js` (new)
  - `apps/admin/src/lib/pwa/offline-html.ts` (new)
  - `apps/admin/src/lib/pwa/offline-html.test.ts` (new)
  - `apps/admin/src/app/offline/[locale]/route.ts` (new)
  - `apps/admin/src/app/offline/[locale]/route.test.ts` (new)
  - `apps/admin/src/proxy.ts`
  - `apps/admin/src/proxy.test.ts`
- **Steps (TDD):**
  1. Add unit tests `offline-html.test.ts`, `route.test.ts`, and extend `proxy.test.ts` (T4, T5) asserting localized HTML generation from message catalogs, light/dark token styling, `<button id="offline-retry">`, `<script src="/offline-retry.js" defer>` (no inline `<script>`), `generateStaticParams` returning `es-AR` and `en-US`, 404 for unknown locales, and `proxy.ts` bypassing auth + `intlMiddleware` for `/sw.js`, `/offline-retry.js`, `/assets/img/apple-touch-icon.png`, `/offline/es-AR`, and `/offline/en-US` while still redirecting `/offline` and `/offline/fr-FR`. Watch them fail.
  2. Add the `offline` namespace (`title`, `heading`, `description`, `retry`) to both `apps/admin/messages/es-AR.json` and `apps/admin/messages/en-US.json`.
  3. Create `apps/admin/public/offline-retry.js` (wires `#offline-retry` click to `window.location.reload()`).
  4. Create `apps/admin/src/lib/pwa/offline-html.ts` (pure HTML builder reading from `messages/{es-AR,en-US}.json`, HTML-escaping values, inline CSS mirroring `@idcr/ui` light/dark tokens + safe-area insets, referencing precached `/assets/img/icon-192.png` and `/offline-retry.js`).
  5. Create `apps/admin/src/app/offline/[locale]/route.ts` (`export const dynamic = "force-static"`, `export const dynamicParams = false`, `generateStaticParams`, `GET` awaiting `params` and returning `text/html; charset=utf-8` or 404).
  6. Update `apps/admin/src/proxy.ts` to export `isPublicOfflinePath(pathname)` matching exact `routing.locales.map((l) => \`/offline/${l}\`)`and returning`NextResponse.next()`before`intlMiddleware`.
- **Verify:**
  - `pnpm --filter @idcr/admin test -- src/lib/pwa/offline-html.test.ts src/app/offline/\[locale\]/route.test.ts src/proxy.test.ts`
  - `pnpm --filter @idcr/admin type-check`
  - `pnpm --filter @idcr/admin lint`
- **Commit:** `feat(ICR-125): add static bilingual offline fallback route and proxy bypass`

## Checkpoint 3 — PII-safe service worker, `/sw.js` headers, CSP `worker-src`, ESLint globals & SW registrar (AC3, AC4, AC5, AC6)

- **Files touched:**
  - `apps/admin/config/securityHeaders.js`
  - `apps/admin/config/securityHeaders.test.ts`
  - `apps/admin/config/headers.js`
  - `apps/admin/config/headers.test.ts` (new)
  - `apps/admin/public/sw.js` (new)
  - `apps/admin/src/lib/pwa/sw.test.ts` (new)
  - `apps/admin/src/components/pwa/service-worker-register.tsx` (new)
  - `apps/admin/src/components/pwa/service-worker-register.test.tsx` (new)
  - `apps/admin/src/app/[locale]/layout.tsx`
  - `apps/admin/eslint.config.mjs`
- **Steps (TDD):**
  1. Extend `apps/admin/config/securityHeaders.test.ts`, add `apps/admin/config/headers.test.ts`, add `apps/admin/src/lib/pwa/sw.test.ts` (`node:vm` real-file SW harness), and add `apps/admin/src/components/pwa/service-worker-register.test.tsx` (T3, T6, T7). Watch them fail.
  2. Update `apps/admin/config/securityHeaders.js` to add `worker-src 'self'` to `buildAdminCsp()` and export `buildServiceWorkerHeaders()` (`Content-Type: application/javascript; charset=utf-8`, `Cache-Control: no-cache, no-store, must-revalidate`, `Service-Worker-Allowed: /`).
  3. Update `apps/admin/config/headers.js` to append the `/sw.js` rule using `buildServiceWorkerHeaders()`.
  4. Create `apps/admin/public/sw.js` implementing:
     - `PRECACHE_NAME = "idcr-admin-precache-v1"` and `RUNTIME_CACHE_NAME = "idcr-admin-runtime-v1"`.
     - `install`: precaches `/offline/es-AR`, `/offline/en-US`, `/offline-retry.js`, and all five public icons with `{ credentials: "omit", cache: "reload" }`, then `self.skipWaiting()`.
     - `activate`: purges stale `idcr-admin-*` caches and calls `self.clients.claim()`.
     - `fetch`: bypasses non-`GET`, cross-origin, `/api` + `/api/*`, and all RSC/Router/Action requests (`RSC`, `Next-Router-State-Tree`, `Next-Router-Prefetch`, `Next-Action`, `_rsc`); network-only (never cached) navigations with locale-resolved offline fallback; strict static-only runtime cache for `/_next/static/*` and `/assets/*` (blocking `Authorization`, `Range`, non-200, non-`basic`, `no-store`/`private`, `text/html`, `text/x-component`).
  5. Create `apps/admin/src/components/pwa/service-worker-register.tsx` and mount `<ServiceWorkerRegister />` inside `apps/admin/src/app/[locale]/layout.tsx`.
  6. Update `apps/admin/eslint.config.mjs` with a `public/sw.js` config block declaring Service Worker readonly globals.
- **Verify:**
  - `pnpm --filter @idcr/admin test -- config/securityHeaders.test.ts config/headers.test.ts src/lib/pwa/sw.test.ts src/components/pwa/service-worker-register.test.tsx`
  - `pnpm --filter @idcr/admin type-check`
  - `pnpm --filter @idcr/admin lint`
- **Commit:** `feat(ICR-125): add PII-safe service worker, headers, CSP worker-src, and registrar`

## Checkpoint 4 — Runtime Cache Storage cleanup on sign-out (AC5)

- **Files touched:**
  - `apps/admin/src/lib/pwa/cache-cleanup.ts` (new)
  - `apps/admin/src/lib/pwa/cache-cleanup.test.ts` (new)
  - `apps/admin/src/components/shell/sign-out-button.tsx`
  - `apps/admin/src/components/shell/sign-out-button.test.tsx`
- **Steps (TDD):**
  1. Add `apps/admin/src/lib/pwa/cache-cleanup.test.ts` and extend `apps/admin/src/components/shell/sign-out-button.test.tsx` (T8) proving `idcr-admin-runtime-*` caches are cleared after 200 `DELETE /api/auth/session` (preserving `idcr-admin-precache-*` and non-app caches), untouched on 500/network failure, and best-effort when Cache API rejects. Watch them fail.
  2. Create `apps/admin/src/lib/pwa/cache-cleanup.ts` exporting `ADMIN_RUNTIME_CACHE_PREFIX = "idcr-admin-runtime-"` and `clearAdminRuntimeCaches()`.
  3. Update `apps/admin/src/components/shell/sign-out-button.tsx` to call `await clearAdminRuntimeCaches()` inside a `try/catch` right after `DELETE /api/auth/session` returns `response.ok` and before `router.push("/login")`.
- **Verify:**
  - `pnpm --filter @idcr/admin test -- src/lib/pwa/cache-cleanup.test.ts src/components/shell/sign-out-button.test.tsx src/components/shell/topbar.test.tsx`
  - `pnpm --filter @idcr/admin type-check`
  - `pnpm --filter @idcr/admin lint`
- **Commit:** `feat(ICR-125): clear app-owned runtime caches on sign-out`

## Checkpoint 5 — End-to-end Playwright PWA specs (AC1–AC6)

- **Files touched:**
  - `apps/admin/e2e/api/pwa-assets.smoke.spec.ts` (new)
  - `apps/admin/e2e/admin/pwa.smoke.spec.ts` (new)
- **Steps:**
  1. Add `apps/admin/e2e/api/pwa-assets.smoke.spec.ts` (`apiAdmin`) verifying unauthenticated HTTP 200 and headers/dimensions for `/manifest.webmanifest`, all 4 manifest icons (`any` + `maskable`, 192/512 PNG IHDR dimensions), `/assets/img/apple-touch-icon.png` (180×180), `/sw.js` (`Content-Type`, `Cache-Control`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `worker-src 'self'`, `nosniff`, `Referrer-Policy`), and `/offline/{es-AR,en-US}`.
  2. Add `apps/admin/e2e/admin/pwa.smoke.spec.ts` (`e2eAdmin`) verifying:
     - Rendered `<head>` PWA tags on both `/es-AR/login` and `/en-US/login`: `<link rel="manifest" href="/manifest.webmanifest">`, `viewport` containing `viewport-fit=cover`, `theme-color`, `apple-mobile-web-app-capable`, and `<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">`.
     - Browser PWA installability pass via Playwright CDP (`const cdp = await page.context().newCDPSession(page)`): invoke `Page.getAppManifest` asserting a valid `/manifest.webmanifest` URL and `errors: []`, and invoke `Page.getInstallabilityErrors` asserting `installabilityErrors: []` (replacing Lighthouse's removed PWA audit category in Lighthouse 12+ with Chromium's real DevTools installability checks; runs cleanly on secure contexts — `http://localhost` locally and HTTPS on `previewAdmin` / `stagingAdmin` QA).
     - Clean `/sw.js` registration with zero console/CSP errors, offline navigation (`context.setOffline(true)`) showing the styled bilingual fallback with retry button in both `es-AR` and `en-US`, and Cache Storage containing zero HTML/RSC/`/api/*` entries.
- **Verify:**
  - `pnpm --filter @idcr/admin build`
  - Start local production server (`PORT=3015 pnpm --filter @idcr/admin start` temporarily in background, tear down after) and run `BASE_URL=http://localhost:3015 pnpm --filter @idcr/admin e2e -- e2e/api/pwa-assets.smoke.spec.ts e2e/admin/pwa.smoke.spec.ts` (`http://localhost` satisfies Chromium's secure-context requirement for `Page.getInstallabilityErrors`, matching HTTPS `previewAdmin` / `stagingAdmin` QA).
  - `pnpm --filter @idcr/admin type-check` and `pnpm --filter @idcr/admin lint`.
- **Commit:** `test(ICR-125): add Playwright PWA asset, installability, header, and offline smoke specs`

## Checkpoint 6 — Documents, changeset, and lessons (before the first gate)

- **Files touched:**
  - `docs/architecture/admin-navigation.md`
  - `CLAUDE.md`
  - `.changeset/icr-125-admin-pwa-shell.md` (new)
  - `tasks/lessons.md` (gitignored, not committed)
- **Steps:**
  1. Update `docs/architecture/admin-navigation.md`: document the shipped ICR-125 PWA shell (maskable icons, 180×180 `apple-touch-icon`, `viewport-fit=cover`, `appleWebApp` + `apple-mobile-web-app-capable` Next.js 16 quirk, static PII-safe `/sw.js`, `/sw.js` headers + `worker-src 'self'`, static `/offline/{es-AR,en-US}` + `/offline-retry.js`, `proxy.ts` bypasses, `SignOutButton` runtime cache cleanup) and trim those completed items from `## Deferred`.
  2. Update the `admin-navigation.md` one-line description in `CLAUDE.md` under `## Documentation`.
  3. Add `.changeset/icr-125-admin-pwa-shell.md`:

     ```md
     ---
     "@idcr/admin": minor
     ---

     ICR-125: Complete admin PWA shell with maskable and iOS icons, viewport-fit=cover, PII-safe service worker, bilingual offline fallback, and sign-out runtime cache cleanup.
     ```

  4. Append a short lesson to `tasks/lessons.md` (gitignored, do not `git add`): note that `next@16.2.11`'s `metadata.appleWebApp.capable` emits only `mobile-web-app-capable`, requiring `metadata.other["apple-mobile-web-app-capable"]` for iOS Safari, and that SW precache routes must bypass `next-intl` middleware (with `credentials: "omit"`) to avoid clobbering `NEXT_LOCALE`.

- **Verify:**
  - `pnpm format:check` on all touched files (run `pnpm format` if needed).
- **Commit:** `docs(ICR-125): document admin PWA shell and add admin minor changeset`

## Checkpoint 7 — Full verification stack

- **Verify:**
  - `pnpm type-check`
  - `pnpm lint`
  - `pnpm test:local`
  - `pnpm build:local`
- **No commit** unless verification reveals a fix (then commit as `fix(ICR-125): …`).
