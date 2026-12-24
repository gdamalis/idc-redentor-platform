# ICR-23 — Plan

Spec: [`ICR-23-standardize-apps-web-src-components.md`](./ICR-23-standardize-apps-web-src-components.md).
All work happens in the worktree `.claude/worktrees/ICR-23`.

## Checkpoint 1 — Convert the 6 default-exported components to named exports, replace the cross-folder relative import, and update call sites/tests (AC 1 & AC 3)

- **Files touched:**
  - Add `apps/web/src/component-conventions.test.ts` (TDD red first)
  - Edit `apps/web/src/components/features/blog-post-details/BlogPostDetails.tsx`
  - Edit `apps/web/src/components/features/blog-post-details/index.ts`
  - Edit `apps/web/src/components/features/sermon-details/SermonDetails.tsx`
  - Edit `apps/web/src/components/features/sermon-details/index.ts`
  - Edit `apps/web/src/components/features/info-community/InfoCommunity.tsx`
  - Edit `apps/web/src/components/features/info-community/index.ts`
  - Edit `apps/web/src/components/shared/language-switcher/LanguageSwitcher.tsx`
  - Add `apps/web/src/components/shared/language-switcher/index.ts`
  - Edit `apps/web/src/components/shared/social-links/SocialLinks.tsx`
  - Edit `apps/web/src/components/shared/social-links/index.ts`
  - Edit `apps/web/src/components/shared/bible-verse/BibleVerse.tsx`
  - Edit `apps/web/src/components/shared/bible-verse/index.ts`
  - Edit `apps/web/src/app/[locale]/blog/[slug]/page.tsx`
  - Edit `apps/web/src/app/[locale]/blog/[slug]/page.test.tsx`
  - Edit `apps/web/src/app/[locale]/community/page.tsx`
  - Edit `apps/web/src/components/features/contact-form/ContactForm.tsx`
  - Edit `apps/web/src/components/shared/navbar/Navbar.tsx`
  - Edit `apps/web/src/components/shared/footer/Footer.tsx`
  - Edit `apps/web/src/components/features/sermon-details/SermonDetails.test.tsx`
  - Edit `apps/web/src/components/shared/bible-verse/BibleVerse.test.tsx`
- **Steps:**
  1. **Red (TDD):** Create `apps/web/src/component-conventions.test.ts` (`// @vitest-environment node`) with the 4 static guardrail assertions (zero `export default`, every folder has an explicit named `index.ts` barrel, zero `../` ES imports in non-test files and only `package.json` allowed in tests, zero deep imports bypassing standardized barrels). Run `pnpm --filter @idcr/web exec vitest run src/component-conventions.test.ts` and confirm all 4 assertions fail on the current tree.
  2. Convert the 6 components from `export default` to named exports (`export function ...` / `export async function ...`).
  3. Add `apps/web/src/components/shared/language-switcher/index.ts` (`LanguageSwitcher`, `type LanguageSwitcherProps`) and update the 5 barrels (`blog-post-details`, `sermon-details`, `info-community`, `social-links`, `bible-verse`) to explicit named re-exports.
  4. Update all 6 production call sites (`blog/[slug]/page.tsx`, `community/page.tsx`, `ContactForm.tsx`, `Navbar.tsx`, `Footer.tsx`) to named barrel imports via `@src/components/...`, and update the 3 test files (`blog/[slug]/page.test.tsx`, `SermonDetails.test.tsx`, `BibleVerse.test.tsx`).
- **Verification:**
  - `pnpm --filter @idcr/web exec vitest run src/app/[locale]/blog/[slug]/page.test.tsx src/app/[locale]/predicas/[slug]/page.test.tsx src/components/features/sermon-details/SermonDetails.test.tsx src/components/shared/bible-verse/BibleVerse.test.tsx src/components/shared/footer/Footer.test.tsx src/components/shared/navbar/Navbar.test.tsx` passes.
  - `pnpm --filter @idcr/web exec vitest run src/component-conventions.test.ts` passes the `export default` and `../` checks (only the Checkpoint 2 barrel/deep-import checks remain red until Checkpoint 2).
  - `pnpm type-check` and `pnpm lint` pass.
- **Commit:** `chore(ICR-23): convert remaining default component exports and relative imports` (stage everything except `component-conventions.test.ts`, which lands green in Checkpoint 2, or commit once Checkpoint 2 makes all 4 assertions green — keep every commit green on `vitest`).

## Checkpoint 2 — Add `consent-banner` barrel, standardize all remaining barrels to explicit named re-exports, and land convention guardrails (AC 2)

- **Files touched:**
  - Add `apps/web/src/components/shared/consent-banner/index.ts`
  - Edit `apps/web/src/app/[locale]/layout.tsx`
  - Edit `apps/web/src/app/[locale]/layout.metadata.test.ts`
  - Edit `apps/web/src/app/[locale]/layout.not-found.test.tsx`
  - Edit `apps/web/src/app/[locale]/come-meet-us/page.tsx`
  - Edit the 11 remaining `export * from` barrels to explicit named re-exports:
    - `apps/web/src/components/shared/header/index.ts`
    - `apps/web/src/components/shared/json-ld/index.ts`
    - `apps/web/src/components/shared/main-menu/index.ts`
    - `apps/web/src/components/shared/portal/index.ts`
    - `apps/web/src/components/shared/vercel-insights/index.ts`
    - `apps/web/src/components/features/blog-section/index.ts`
    - `apps/web/src/components/features/community-event/index.ts`
    - `apps/web/src/components/features/contact-form/index.ts`
    - `apps/web/src/components/features/creed-section/index.ts`
    - `apps/web/src/components/features/info-connect/index.ts`
    - `apps/web/src/components/features/our-mission-cta/index.ts`
  - Stage `apps/web/src/component-conventions.test.ts`
- **Steps:**
  1. Add `apps/web/src/components/shared/consent-banner/index.ts` (`export { ConsentBanner } from "./ConsentBanner";`).
  2. Update `apps/web/src/app/[locale]/layout.tsx` and its two test mocks (`layout.metadata.test.ts`, `layout.not-found.test.tsx`) to `@src/components/shared/consent-banner`, and update `apps/web/src/app/[locale]/come-meet-us/page.tsx` to `@src/components/features/info-connect`.
  3. Convert the 11 remaining `export * from` barrels to explicit named re-exports (`export { Name } from "./File";` + `export type { NameProps } from "./File";` where exported).
  4. Verify `apps/web/src/component-conventions.test.ts` passes all 4 assertions.
- **Verification:**
  - `pnpm --filter @idcr/web exec vitest run src/component-conventions.test.ts src/app/[locale]/layout.metadata.test.ts src/app/[locale]/layout.not-found.test.tsx src/components/shared/consent-banner/ConsentBanner.test.tsx src/design-tokens.test.ts` passes.
  - `pnpm type-check` and `pnpm lint` pass.
  - `pnpm format:check` passes on all touched files.
- **Commit:** `chore(ICR-23): standardize component folder barrels and add convention guardrails`

## Checkpoint 3 — Update architecture docs and record lesson (before first gate)

- **Files touched:**
  - Edit `docs/architecture/code-patterns-and-conventions.md`
  - Update `<mainRepoRoot>/tasks/lessons.md` (gitignored, local only — record any lesson or "nothing learned"; never committed)
  - No `.changeset/*.md` file (`chore` → no changeset per `docs/architecture/versioning.md`)
- **Steps:**
  1. Update `docs/architecture/code-patterns-and-conventions.md` (`✅ Resolved`, `Still open`, `Finding → ticket map`, and `§8.4 Exports`).
  2. Record a lesson (or nothing learned) in `<mainRepoRoot>/tasks/lessons.md`.
- **Verification:**
  - `pnpm format:check` passes on edited markdown.
  - `pnpm lint` passes.
- **Commit:** `docs(ICR-23): document completed component export and barrel standardization`

## Checkpoint 4 — Full local verification stack (AC 4)

- **Files touched:** none (unless a check reveals an issue to fix).
- **Steps:** Run the full local verification stack from the worktree root:
  - `pnpm type-check`
  - `pnpm lint`
  - `pnpm test:local`
  - `pnpm build:local`
- **Verification:** All four commands exit 0; `git status` clean.
- **Commit:** none (fix-ups only if required).

## Checkpoint 5 — End-to-end acceptance QA (AC 5, post-merge on staging)

- **Files touched:** none.
- **Steps:** Per `yoke.config.json` (`standard` tier, `qa.apps` → `web`), post-merge QA verifies on `https://staging.idcredentor.org` in both `es-AR` and `en-US`:
  - Home (`/es-AR`, `/en-US`): navbar `LanguageSwitcher` toggles locales, footer `SocialLinks` render with working links, `ConsentBanner` renders when no consent preference is stored.
  - Community (`/es-AR/community`, `/en-US/community`): `InfoCommunity` renders identically with zero console errors.
  - Come meet us (`/es-AR/come-meet-us`, `/en-US/come-meet-us`): `InfoConnect` and `ContactForm` (including `BibleVerse`) render with zero console errors.
  - Blog post detail (`/es-AR/blog/<slug>`, `/en-US/blog/<slug>`) and sermon detail (`/es-AR/predicas/<slug>`, `/en-US/predicas/<slug>`): `BlogPostDetails` and `SermonDetails` render identically with zero console/hydration errors.
- **Verification:** Acceptance QA passes with zero regressions across both locales.
- **Commit:** none.
