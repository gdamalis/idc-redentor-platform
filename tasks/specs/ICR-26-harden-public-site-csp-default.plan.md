# ICR-26 Implementation Plan

Spec: [`ICR-26-harden-public-site-csp-default.md`](./ICR-26-harden-public-site-csp-default.md)

> **Notes on repo conventions:**
>
> - `commitType` is `chore`, so no `.changeset/*.md` file is created (`docs/architecture/versioning.md`).
> - `tasks/lessons.md` is gitignored (`.gitignore:55`); only record a local note there if a non-obvious pitfall occurs during implementation, never stage it.
> - `apps/web/config/**` is a sensitive path (`yoke.config.json:300`), so keep changes minimal, exact, and well-tested before the first gate.

## Checkpoint 1 — Harden public site CSP directives and tests (AC1, AC2)

- **Files touched:**
  - `apps/web/config/securityHeaders.js`
  - `apps/web/config/securityHeaders.test.ts`
- **Work:**
  1. In `apps/web/config/securityHeaders.js`, add top-level directive constants (`FRAME_ANCESTORS`, `DEFAULT_SRC`, `STYLE_SRC`, `FONT_SRC`, `FRAME_SRC`, `OBJECT_SRC`, `BASE_URI`, `FORM_ACTION`) alongside the preserved `SCRIPT_SRC`, `CONNECT_SRC`, `IMG_SRC`, and `MEDIA_SRC` constants, and join all 12 directives in `buildCsp()`.
  2. In `apps/web/config/securityHeaders.test.ts`, add assertions covering every new directive (`default-src 'self'`, `frame-src 'self' https://www.google.com`, `style-src 'self' 'unsafe-inline'`, `font-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`) and every preserved directive (`frame-ancestors`, `script-src`, `connect-src`, `img-src`, `media-src`), while keeping prod/preview parity assertions.
- **Verification steps:**
  - `pnpm --filter @idcr/web test config/securityHeaders.test.ts`
  - `pnpm lint`
  - `pnpm type-check`
- **Commit message:** `chore(ICR-26): harden public site CSP directives and add header tests`

## Checkpoint 2 — Localize map iframe title in `CommunityEvent` and locale files (AC3, AC4)

- **Files touched:**
  - `apps/web/public/locales/es-AR.json`
  - `apps/web/public/locales/en-US.json`
  - `apps/web/src/components/features/community-event/CommunityEvent.tsx`
  - `apps/web/src/components/features/community-event/CommunityEvent.test.tsx` (new)
  - `apps/web/src/i18n/messages.test.ts`
- **Work:**
  1. Add `"map-title": "Mapa de ubicación de Iglesia de Cristo Redentor"` under `Connect` in `apps/web/public/locales/es-AR.json` and `"map-title": "Location map of Redentor Church of Christ"` under `Connect` in `apps/web/public/locales/en-US.json`.
  2. Update `CommunityEvent` in `apps/web/src/components/features/community-event/CommunityEvent.tsx` to an `async` RSC calling `const t = await getTranslations("Connect")` from `"next-intl/server"` and rendering `title={t("map-title")}` on the Google Maps `<iframe>` (keeping `src={content.location.mapEmbedUrl}` with no API key added).
  3. Add `apps/web/src/components/features/community-event/CommunityEvent.test.tsx` asserting `getTranslations("Connect")` usage, localized `title`, `src` passthrough, and no iframe when `mapEmbedUrl` is absent.
  4. Add an assertion in `apps/web/src/i18n/messages.test.ts` verifying `Connect.map-title` exists in both locales and contains the full church name in each locale.
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/components/features/community-event/CommunityEvent.test.tsx src/i18n/messages.test.ts`
  - `pnpm lint`
  - `pnpm type-check`
- **Commit message:** `chore(ICR-26): localize map iframe title in CommunityEvent`

## Checkpoint 3 — Update CSP documentation and run full local verification stack (AC6)

- **Files touched:**
  - `docs/architecture/architecture.md`
  - `CLAUDE.md`
- **Work:**
  1. Update `docs/architecture/architecture.md` (§ Security posture) to reflect all 12 public site CSP directives, including `default-src 'self'` and `frame-src 'self' https://www.google.com` for the `come-meet-us` Google Maps embed.
  2. Update `CLAUDE.md` (§ Security / CSP) concisely to match the hardened public CSP.
- **Verification steps:**
  - `pnpm type-check`
  - `pnpm lint`
  - `pnpm test:local`
  - `pnpm build:local`
- **Commit message:** `docs(ICR-26): document hardened public site CSP directives`

## Checkpoint 4 — End-to-end / live browser verification (AC3, AC5)

- **Files touched:** None (executed against the PR's Vercel preview deployment `qa.env.preview` pre-merge and `qa.env.staging` post-merge; no committed Phase 1 Playwright specs).
- **Verification steps:**
  1. Inspect HTTP `Content-Security-Policy` response headers on the target deployment and confirm all 12 directives match AC1.
  2. Open home (`/`), `come-meet-us`, `community`, `blog`, and `predicas` (including at least one sermon detail page with Vercel Blob `<audio>` and a page with Vercel Blob images) in both `es-AR` and `en-US` in a real browser.
  3. Verify zero CSP console violations across all 5 routes in both locales; confirm GTM/GA4, Vercel Analytics/SpeedInsights, self-hosted fonts, and Vercel Blob images/audio load cleanly.
  4. Verify `/es-AR/come-meet-us` and `/en-US/come-meet-us` render the Google Maps iframe (with no Maps API key) and carry the localized `title` containing the full church name in each locale.
- **Commit message:** None (verification-only checkpoint; if a live CSP violation surfaces on any route, address it in a follow-up commit and re-verify Checkpoints 1–4).
