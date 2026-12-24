# ICR-107: Allowlist `vercel.live` in preview-only CSP branch (unblock the Vercel toolbar)

## Acceptance criteria reading

1. **AC1 — Zero `vercel.live` / `*.vercel.live` CSP violations on Vercel preview deploys:**
   On a Vercel preview deployment (`VERCEL_ENV=preview`, where `apps/web/config/headers.js` sets `previewLike = true`), loading home (`/`), a blog post (`/blog/<slug>`), and `/come-meet-us` produces zero `Content-Security-Policy` console errors or blocked requests from `vercel.live` or `*.vercel.live` (or the toolbar's documented Pusher/Vercel subresources), while keeping all baseline `ICR-26` directives and existing integrations (Google Maps embed, Vercel Blob media, GTM/GA4, self-hosted fonts) intact.

2. **AC2 — Vercel feedback toolbar loads cleanly on the preview URL:**
   On the Vercel preview deployment, Vercel's injected feedback toolbar (`https://vercel.live/_next-live/feedback/feedback.js` and its shadow-DOM host/UI assets) loads cleanly without CSP blockage and renders its toolbar trigger/entry point cleanly on the page.

3. **AC3 — Production CSP byte-for-byte unchanged with zero `vercel.live` references:**
   When `previewLike` is `false`, omitted (`buildSecurityHeaders()` / `buildSecurityHeaders({})`), `null`/`undefined`, or any non-boolean truthy value (strict `previewLike === true` check), `buildSecurityHeaders()` emits a `Content-Security-Policy` header **byte-for-byte identical** to the post-`ICR-26` production policy:

   ```text
   frame-ancestors 'self'; default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://*.googletagmanager.com https://va.vercel-scripts.com; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://va.vercel-scripts.com https://vitals.vercel-insights.com; frame-src 'self' https://www.google.com; img-src 'self' data: https://www.google-analytics.com https://*.google-analytics.com https://*.googletagmanager.com https://images.unsplash.com https://*.public.blob.vercel-storage.com; media-src 'self' https://*.public.blob.vercel-storage.com; object-src 'none'; base-uri 'self'; form-action 'self'
   ```

   containing zero references to `vercel.live`, `pusher.com`, `assets.vercel.com`, `https://vercel.com`, or `blob:`. All non-CSP security headers remain unchanged across both production and preview. Asserted in `apps/web/config/securityHeaders.test.ts`.

4. **AC4 — Fail-closed guard on `VERCEL_ENV`:**
   `apps/web/config/headers.js` computes `previewLike = process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development"`. In non-development builds (`NODE_ENV="production"` or `"test"`), an undefined `VERCEL_ENV`, `"production"`, empty string `""`, or any unrecognized value (e.g. `"staging"`, `"canary"`) yields `previewLike = false` and emits the exact strict production CSP with zero toolbar origins. Only `VERCEL_ENV === "preview"` (which covers both Vercel PR previews and the `staging.idcredentor.org` branch deploy) or `NODE_ENV === "development"` activates the preview-only allowlist. Asserted directly against `apps/web/config/headers.js` in `apps/web/config/headers.test.ts`.

5. **AC5 — Full local verification stack passes:**
   `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` all pass cleanly.

## Files to add or change, and tests

### Production files

- **`apps/web/config/securityHeaders.js`** (change) — Re-enable strict `previewLike === true` branching inside `buildCsp(previewLike = false)` and pass `options?.previewLike === true` from `buildSecurityHeaders(options = {})`. Keep all 12 production directive constants verbatim and compose the 6 preview-only directive constants directly from them, matching the current official Vercel Toolbar CSP documentation (`https://vercel.com/docs/vercel-toolbar/managing-toolbar#using-a-content-security-policy`, verified 2026-12-24, `lastUpdated: 2026-10-29`):
  - ``PREVIEW_SCRIPT_SRC = `${SCRIPT_SRC} https://vercel.live` ``
  - ``PREVIEW_STYLE_SRC = `${STYLE_SRC} https://vercel.live` `` (`'unsafe-inline'` is already in `STYLE_SRC`)
  - ``PREVIEW_FONT_SRC = `${FONT_SRC} https://vercel.live https://assets.vercel.com` ``
  - ``PREVIEW_CONNECT_SRC = `${CONNECT_SRC} https://vercel.live wss://ws-us3.pusher.com` ``
  - ``PREVIEW_FRAME_SRC = `${FRAME_SRC} https://vercel.live` ``
  - ``PREVIEW_IMG_SRC = `${IMG_SRC} https://vercel.live https://vercel.com blob:` `` (`data:` is already in `IMG_SRC`)

  Keep the other 6 directives (`FRAME_ANCESTORS`, `DEFAULT_SRC`, `MEDIA_SRC`, `OBJECT_SRC`, `BASE_URI`, `FORM_ACTION`) and all 6 non-CSP headers identical across production and preview.

- **`.changeset/icr-107-allowlist-vercel-live-in-preview.md`** (add) — `@idcr/web: patch` changeset for this `fix` PR per `docs/architecture/versioning.md`.

- **`apps/web/config/headers.js`** (no change) — Already implements the fail-closed `previewLike` guard and forwards `{ previewLike }` to `buildSecurityHeaders({ previewLike })`.

### Tests (and how each fails on the old code)

- **`apps/web/config/securityHeaders.test.ts`** (change) — Replace the obsolete `expect(prev).toEqual(prod)` test with targeted assertions:
  1. **Production byte-for-byte identity & zero toolbar origins:** Assert `buildSecurityHeaders({ previewLike: false })`, `buildSecurityHeaders()`, `buildSecurityHeaders({})`, and non-boolean truthy `{ previewLike: "preview" as unknown as boolean }` all emit the exact post-`ICR-26` production `Content-Security-Policy` string verbatim and match none of `vercel.live`, `pusher.com`, `assets.vercel.com`, `https://vercel.com`, or `blob:`.
  2. **Preview allowlist exactness & baseline preservation:** Assert `buildSecurityHeaders({ previewLike: true })` emits the exact expected values for all 6 toolbar-extended directives (`script-src`, `style-src`, `font-src`, `connect-src`, `frame-src`, `img-src`), keeps all 6 untouched directives (`frame-ancestors`, `default-src`, `media-src`, `object-src`, `base-uri`, `form-action`) byte-for-byte equal to production, and keeps all 6 non-CSP headers equal to production.
  - _Fails on old code:_ Old `buildSecurityHeaders({ previewLike: true })` ignores `previewLike` and returns the production CSP, so every preview directive assertion (`script-src`, `style-src`, `font-src`, `connect-src`, `frame-src`, `img-src`) fails immediately because `https://vercel.live`, `wss://ws-us3.pusher.com`, `https://assets.vercel.com`, `https://vercel.com`, and `blob:` are all missing.

- **`apps/web/config/headers.test.ts`** (add, matching `apps/admin/config/headers.test.ts`) — Invoke `apps/web/config/headers.js` directly across an env matrix (using `vi.stubEnv` / `vi.unstubAllEnvs` in `afterEach`):
  1. `VERCEL_ENV="production"`, `NODE_ENV="production"` → exact production CSP, zero toolbar origins.
  2. `VERCEL_ENV` undefined, `NODE_ENV="production"` → exact production CSP (fail-closed).
  3. Unrecognized `VERCEL_ENV` (`"staging"`, `"canary"`, `""`), `NODE_ENV="production"` → exact production CSP (fail-closed).
  4. `VERCEL_ENV="preview"`, `NODE_ENV="production"` → preview CSP containing the Vercel Toolbar allowlist.
  5. `VERCEL_ENV` undefined, `NODE_ENV="development"` → preview CSP containing the Vercel Toolbar allowlist.
  - _Fails on old code:_ Cases (4) and (5) fail immediately on old code because `headers.js` passes `{ previewLike: true }` into `buildSecurityHeaders()`, which currently ignores it and returns the production CSP without `https://vercel.live` or `wss://ws-us3.pusher.com`.

## Assumptions

- **Exact Vercel Toolbar CSP origins without speculative wildcards:** Use the exact directive/origin table from the current official Vercel Toolbar CSP documentation (`https://vercel.com/docs/vercel-toolbar/managing-toolbar#using-a-content-security-policy`, verified 2026-12-24, `lastUpdated: 2026-10-29`): `https://vercel.live` across `script-src`, `style-src`, `font-src`, `connect-src`, `frame-src`, and `img-src`; `wss://ws-us3.pusher.com` in `connect-src`; `https://assets.vercel.com` in `font-src`; and `https://vercel.com` + `blob:` in `img-src` (omitting already-present `'unsafe-inline'` in `style-src` and `data:` in `img-src`). Do not add speculative wildcards (`https://*.vercel.live`, `wss://*.pusher.com`). If live preview QA observes an additional required toolbar origin, only that observed origin is added in a follow-up commit with matching unit-test coverage. Settled by Standing Rule 2 ("Verify Before Integrating"), official Vercel docs, and the ticket's instruction "Do not broaden speculatively beyond observed toolbar origins."
- **Scope is `apps/web` only:** `apps/admin` is out of scope. Settled by ticket metadata (`Apps: web`) and Related files (`apps/web/config/*`).
- **`apps/web/next.config.ts` needs no `images.remotePatterns` change:** The Vercel Toolbar injects its own DOM/Shadow-DOM `<img>` elements directly rather than using Next.js `<Image>`, so `next.config.ts` stays untouched. Settled by `apps/web/next.config.ts:16-30`.
- **`apps/web/e2e/public/motion-lazy-features.spec.ts` stays untouched:** That existing `ICR-27` e2e file filters `/vercel\.live/i` console errors as a pre-existing workaround; editing it is outside this ticket's scope and Related files. Settled by ticket Scope and `06-autonomous-runner.md` (never widen scope).
- **Include a `@idcr/web` patch changeset:** `commitType` is `fix`, which maps to `patch` for `@idcr/web`. Settled by `docs/architecture/versioning.md:53-59`.
- **Anonymous live preview verification of AC2:** Automated preview QA runs without a personal Vercel account, so AC2 is verified by confirming the Vercel Toolbar script (`https://vercel.live/_next-live/feedback/feedback.js`) loads with HTTP 200 and zero CSP violations and mounts its toolbar host/entry UI cleanly on the preview URL (interactive signed-in comment authoring requires a human Vercel login). Settled by `yoke.config.json` (`qa.env.preview`, no Vercel auth credentials provisioned) and official Vercel Toolbar docs ("The Vercel Toolbar starts asleep by default… click the toolbar or press Ctrl").

## Documents to update

- **`docs/architecture/architecture.md`** (§ Security posture, line 143) — Note that production (`previewLike === false`, fail-closed default) keeps the strict post-`ICR-26` CSP with zero toolbar origins, while preview/development (`VERCEL_ENV=preview` or `NODE_ENV=development`) appends the official Vercel Toolbar allowlist (`https://vercel.live`, `wss://ws-us3.pusher.com`, `https://assets.vercel.com`, `https://vercel.com`, `blob:`) to `script-src`, `style-src`, `font-src`, `connect-src`, `frame-src`, and `img-src`.
- **`CLAUDE.md`** (§ Security / CSP, line 135) — Update the concise CSP summary to mention the preview-only (`VERCEL_ENV=preview` / `NODE_ENV=development`, fail-closed) Vercel Toolbar allowlist while noting production stays strictly unchanged.

## Production steps

### At release time

None.

### Not at release time

None.
