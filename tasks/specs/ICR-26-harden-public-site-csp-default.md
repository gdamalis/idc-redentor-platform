# ICR-26: Harden public site CSP (`default-src` + `frame-src` for Google Maps) and localize map iframe title

## Acceptance criteria reading

1. **AC1 — Hardened CSP directives in `apps/web/config/securityHeaders.js`:**
   `buildCsp()` (emitted in the `Content-Security-Policy` header by `buildSecurityHeaders()`) must include all seven new directives with exact values:
   - `default-src 'self'`
   - `frame-src 'self' https://www.google.com`
   - `style-src 'self' 'unsafe-inline'`
   - `font-src 'self'`
   - `object-src 'none'`
   - `base-uri 'self'`
   - `form-action 'self'`

   while preserving all five existing directives verbatim:
   - `frame-ancestors 'self'`
   - `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://*.googletagmanager.com https://va.vercel-scripts.com`
   - `connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://va.vercel-scripts.com https://vitals.vercel-insights.com`
   - `img-src 'self' data: https://www.google-analytics.com https://*.google-analytics.com https://*.googletagmanager.com https://images.unsplash.com https://*.public.blob.vercel-storage.com`
   - `media-src 'self' https://*.public.blob.vercel-storage.com`

   All non-CSP headers (`X-DNS-Prefetch-Control`, `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, `X-XSS-Protection`, `Referrer-Policy`) remain unchanged, and `previewLike: false` vs `previewLike: true` stay identical.

2. **AC2 — Unit test coverage and prod/preview parity in `apps/web/config/securityHeaders.test.ts`:**
   Vitest assertions verify every new directive (`default-src`, `frame-src`, `style-src`, `font-src`, `object-src`, `base-uri`, `form-action`) and all preserved directives (`frame-ancestors`, `script-src`, `connect-src`, `img-src`, `media-src`), plus full header and CSP parity between `previewLike: false` (production) and `previewLike: true` (preview/dev).

3. **AC3 — Google Maps iframe renders on both locale `come-meet-us` routes without an API key:**
   `/es-AR/come-meet-us` and `/en-US/come-meet-us` continue to render the existing `content.location.mapEmbedUrl` inside `CommunityEvent`'s `<iframe>` under the hardened CSP (`frame-src 'self' https://www.google.com`) with no Google Maps JavaScript API and no Maps API key added.

4. **AC4 — Localized map `<iframe>` `title` with full church name and key parity:**
   Replace the hardcoded Spanish `title='Mapa de la iglesia "Iglesia de Cristo"'` in `apps/web/src/components/features/community-event/CommunityEvent.tsx` with a `next-intl` translation (`Connect.map-title`) defined in both `apps/web/public/locales/es-AR.json` and `apps/web/public/locales/en-US.json`, containing the full church name in each locale (`Iglesia de Cristo Redentor` / `Redentor Church of Christ`) and preserving strict locale key parity.

5. **AC5 — Zero CSP console violations across core routes in both locales:**
   In live browser verification across `/es-AR` and `/en-US` for home (`/`), `come-meet-us`, `community`, `blog`, and `predicas` (including a page with Vercel Blob images and a sermon page with Vercel Blob `<audio>`), there are zero Content-Security-Policy console errors or blocked resources: GTM/GA4, Vercel Analytics, Vercel SpeedInsights, self-hosted `next/font/google` fonts (`Outfit`, `Playfair_Display`), Vercel Blob images/audio, and the Google Maps iframe all load cleanly.

6. **AC6 — Full local verification stack passes:**
   `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` all pass cleanly.

## Files to add or change, and tests

### Production files

- **`apps/web/config/securityHeaders.js`** (change) — Define top-level constants `FRAME_ANCESTORS`, `DEFAULT_SRC`, `SCRIPT_SRC`, `STYLE_SRC`, `FONT_SRC`, `CONNECT_SRC`, `FRAME_SRC`, `IMG_SRC`, `MEDIA_SRC`, `OBJECT_SRC`, `BASE_URI`, and `FORM_ACTION` (mirroring `apps/admin/config/securityHeaders.js`) and join them with `"; "` in `buildCsp()`. Preserve all five existing directive strings and all other security headers unchanged.
- **`apps/web/public/locales/es-AR.json`** (change) — Add `"map-title": "Mapa de ubicación de Iglesia de Cristo Redentor"` under `"Connect"`.
- **`apps/web/public/locales/en-US.json`** (change) — Add `"map-title": "Location map of Redentor Church of Christ"` under `"Connect"`.
- **`apps/web/src/components/features/community-event/CommunityEvent.tsx`** (change) — Convert `CommunityEvent` to an `async` React Server Component, call `const t = await getTranslations("Connect")` from `"next-intl/server"`, and set `title={t("map-title")}` on the map `<iframe>`. Keep `CommunityEventProps` unchanged.

### Tests (and how each fails on the old code)

- **`apps/web/config/securityHeaders.test.ts`** (change) — Add assertions using the existing `grab(directive)` helper verifying exact values for all 7 new directives (`default-src`, `frame-src`, `style-src`, `font-src`, `object-src`, `base-uri`, `form-action`) and all 5 preserved directives (`frame-ancestors`, `script-src`, `connect-src`, `img-src`, `media-src`), while retaining and confirming prod/preview equality (`expect(prev).toEqual(prod)`).
  - _Fails on old code:_ `buildSecurityHeaders()` omits all 7 new directives, so `grab("default-src")`, `grab("frame-src")`, `grab("style-src")`, `grab("font-src")`, `grab("object-src")`, `grab("base-uri")`, and `grab("form-action")` each return `""` instead of the expected directive string.
- **`apps/web/src/components/features/community-event/CommunityEvent.test.tsx`** (add) — Mock `next-intl/server` (`getTranslations` returning `(key: string) => key`, matching `SermonDetails.test.tsx`), render `await CommunityEvent({ content })` with `location.mapEmbedUrl`, and assert: (a) `getTranslations` is called with `"Connect"`, (b) the rendered `<iframe>` has `title="map-title"` and `src` equal to `content.location.mapEmbedUrl`, and (c) no `<iframe>` renders when `mapEmbedUrl` is omitted.
  - _Fails on old code:_ Old `CommunityEvent` does not call `getTranslations("Connect")` and renders the hardcoded `title='Mapa de la iglesia "Iglesia de Cristo"'`, so both the `getTranslations` call assertion and the `title` attribute assertion fail. (`await CommunityEvent({ content })` resolves cleanly on the synchronous old component, so the test fails on assertions rather than crashing.)
- **`apps/web/src/i18n/messages.test.ts`** (change) — Add a test verifying `Connect.map-title` exists in both `es-AR.json` and `en-US.json` and contains `"Iglesia de Cristo Redentor"` in `es-AR` and `"Redentor Church of Christ"` in `en-US` (in addition to the existing strict key-parity test).
  - _Fails on old code:_ `Connect.map-title` is absent from both locale files, so `expect(keys).toContain("Connect.map-title")` fails immediately.

## Assumptions

- **Locale namespace, key name, and copy (`Connect.map-title`):** Place the key at `Connect.map-title` with `"Mapa de ubicación de Iglesia de Cristo Redentor"` (`es-AR`) and `"Location map of Redentor Church of Christ"` (`en-US`). Settled by `apps/web/src/app/[locale]/come-meet-us/page.tsx:35` (`getTranslations("Connect")` owns `come-meet-us` copy), `apps/web/public/locales/{es-AR,en-US}.json` (kebab-case keys under `Connect`; full church names in `Metadata.site-name` and `footer.copyright`), and `apps/web/src/i18n/messages.test.ts`.
- **Keep `CommunityEvent` as an async RSC (not `'use client'`):** Calling `await getTranslations("Connect")` directly inside `CommunityEvent` preserves its existing prop interface and avoids adding client JavaScript. Settled by `CLAUDE.md` (§ Code Conventions: RSC-first) and existing RSC components `apps/web/src/components/features/sermon-details/SermonDetails.tsx:39` and `apps/web/src/components/features/blog-post-details/KeywordTags.tsx:14`.
- **Directive constant structure in `apps/web/config/securityHeaders.js`:** Use top-level `UPPER_SNAKE_CASE` constants joined with `"; "` in `buildCsp()`, matching sibling `apps/admin/config/securityHeaders.js:1-38`.
- **No changeset file:** The ticket's commit type is `chore`, which carries no `.changeset/*.md` bump file. Settled by `docs/architecture/versioning.md:53-59`.
- **No `apps/admin` or `next.config.ts` changes:** `apps/admin/config/securityHeaders.js` already declares the hardened directive set, and `apps/web/next.config.ts` already applies `config/headers.js` with no new `next/image` hosts needed. Settled by ticket scope and `apps/admin/config/securityHeaders.js:1-38`.
- **No committed Playwright e2e spec file:** AC3 and AC5 are verified in live browser QA against Vercel preview/staging rather than a committed `apps/web/e2e/` spec. Settled by `CLAUDE.md:28,163` and `yoke.config.json:405` (no committed Phase 1 e2e suite).

## Documents to update

- **`docs/architecture/architecture.md`** (§ Security posture, lines 141–143) — Update the public CSP summary to list the hardened baseline (`default-src 'self'`, `frame-src 'self' https://www.google.com` for the Google Maps embed, `style-src 'self' 'unsafe-inline'`, `font-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`) alongside existing `frame-ancestors`, `script-src`, `connect-src`, `img-src`, and `media-src`.
- **`CLAUDE.md`** (§ Security / CSP, line 129) — Update the concise CSP summary to mention `default-src 'self'`, `frame-src 'self' https://www.google.com`, `style-src`, `font-src`, `object-src 'none'`, `base-uri 'self'`, and `form-action 'self'`.

## Production steps

### At release time

None.

### Not at release time

None.
