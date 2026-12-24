# ICR-107 Implementation Plan

Spec: [`ICR-107-allowlist-vercel-live-in-preview.md`](./ICR-107-allowlist-vercel-live-in-preview.md)

> **Notes on repo conventions:**
>
> - `commitType` is `fix`, so a `@idcr/web: patch` changeset is included before the first gate (`docs/architecture/versioning.md`).
> - `tasks/lessons.md` is gitignored (`.gitignore`); if a non-obvious pitfall surfaces during implementation, record it locally in `<mainRepoRoot>/tasks/lessons.md` and never stage or commit it.
> - `apps/web/config/**` and `apps/web/config/headers.js` are listed in `risk.sensitivePaths` (`yoke.config.json`), so keep edits minimal, fail-closed, and locked by unit tests before the first gate.

## Checkpoint 1 — Re-enable preview-only Vercel Toolbar CSP branch and add unit tests (AC3, AC4)

- **Files touched:**
  - `apps/web/config/securityHeaders.js`
  - `apps/web/config/securityHeaders.test.ts`
  - `apps/web/config/headers.test.ts` (new)
- **Work:**
  1. In `apps/web/config/securityHeaders.js`, keep all 12 post-`ICR-26` production constants untouched and compose the 6 preview-only constants from them:
     - ``PREVIEW_SCRIPT_SRC = `${SCRIPT_SRC} https://vercel.live` ``
     - ``PREVIEW_STYLE_SRC = `${STYLE_SRC} https://vercel.live` ``
     - ``PREVIEW_FONT_SRC = `${FONT_SRC} https://vercel.live https://assets.vercel.com` ``
     - ``PREVIEW_CONNECT_SRC = `${CONNECT_SRC} https://vercel.live wss://ws-us3.pusher.com` ``
     - ``PREVIEW_FRAME_SRC = `${FRAME_SRC} https://vercel.live` ``
     - ``PREVIEW_IMG_SRC = `${IMG_SRC} https://vercel.live https://vercel.com blob:` ``
       Update `buildCsp(previewLike = false)` and `buildSecurityHeaders(options = {})` to branch strictly on `previewLike === true` (`options?.previewLike === true`), keeping all other 6 directives and all 6 non-CSP headers identical across environments.
  2. In `apps/web/config/securityHeaders.test.ts`, replace the obsolete `expect(prev).toEqual(prod)` test with:
     - exact byte-for-byte production CSP assertions for `previewLike: false`, omitted options (`buildSecurityHeaders()`), `{}`, and non-boolean truthy `{ previewLike: "preview" as unknown as boolean }`, plus explicit assertions that none of `vercel.live`, `pusher.com`, `assets.vercel.com`, `https://vercel.com`, or `blob:` appear in the production CSP;
     - exact per-directive preview CSP assertions for `previewLike: true` across all 12 directives plus non-CSP header equality.
  3. Add `apps/web/config/headers.test.ts` (mirroring `apps/admin/config/headers.test.ts`) testing `apps/web/config/headers.js` with `vi.stubEnv` / `vi.unstubAllEnvs` across `VERCEL_ENV="production"`, `VERCEL_ENV=undefined`, unrecognized `VERCEL_ENV` (`"staging"`, `"canary"`, `""`), `VERCEL_ENV="preview"`, and `NODE_ENV="development"`.
- **Verification steps:**
  - `pnpm --filter @idcr/web test config/securityHeaders.test.ts config/headers.test.ts`
  - `pnpm lint`
  - `pnpm type-check`
- **Commit message:** `fix(ICR-107): allowlist Vercel toolbar origins in preview-only web CSP`

## Checkpoint 2 — Update CSP documentation, add patch changeset, record lesson (if any), and run full local verification (AC5)

- **Files touched:**
  - `docs/architecture/architecture.md`
  - `CLAUDE.md`
  - `.changeset/icr-107-allowlist-vercel-live-in-preview.md` (new)
- **Work:**
  1. Update `docs/architecture/architecture.md` (§ Security posture) to document the preview-only (`VERCEL_ENV=preview` / `NODE_ENV=development`, fail-closed) Vercel Toolbar CSP allowlist while confirming production keeps the strict post-`ICR-26` CSP unchanged.
  2. Update `CLAUDE.md` (§ Security / CSP) concisely to match.
  3. Add `.changeset/icr-107-allowlist-vercel-live-in-preview.md` with `"@idcr/web": patch` and a short one-line summary for `ICR-107`.
  4. Review whether any non-obvious lesson was learned; if so, append a concise entry to the gitignored `<mainRepoRoot>/tasks/lessons.md` (otherwise nothing learned; never commit `tasks/lessons.md`).
- **Verification steps:**
  - `pnpm type-check`
  - `pnpm lint`
  - `pnpm test:local`
  - `pnpm build:local`
- **Commit message:** `docs(ICR-107): document preview-only Vercel toolbar CSP allowlist and add changeset`

## Checkpoint 3 — End-to-end / live preview and staging browser verification (AC1, AC2)

- **Files touched:** None (executed against the PR's Vercel preview deployment `qa.env.preview` pre-merge and `qa.env.staging` post-merge; no committed Phase 1 Playwright spec).
- **Verification steps:**
  1. Inspect the HTTP `Content-Security-Policy` response header on the preview deployment (`VERCEL_ENV=preview`) and confirm all 12 directives match the preview CSP specification (all baseline `ICR-26` directives preserved plus the documented Vercel Toolbar allowlist).
  2. Open home (`/es-AR`, `/en-US`), a blog post (`/es-AR/blog/<slug>`), and `/es-AR/come-meet-us` in a real browser on the preview URL.
  3. Verify zero `Content-Security-Policy` console errors or blocked requests from `vercel.live`, `*.vercel.live`, `pusher.com`, `assets.vercel.com`, or `vercel.com`, and zero regressions on Google Maps embed, Vercel Blob media, or self-hosted fonts.
  4. Verify the Vercel feedback toolbar script (`https://vercel.live/_next-live/feedback/feedback.js`) loads cleanly (HTTP 200) and the toolbar host/UI renders cleanly on the preview URL.
- **Commit message:** None (verification-only checkpoint; if live preview QA surfaces an observed toolbar origin missing from the documented list, add only that observed origin with matching unit-test coverage and re-run Checkpoints 1–3).
