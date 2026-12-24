# ICR-244 — Implementation plan

## Checkpoint 1 — Extend `@idcr/ui` brand exports (`BRAND_DARK_COLORS`, `hexToRgba`) & clean `packages/ui`

- **Files touched:**
  - `packages/ui/src/brand.ts`
  - `packages/ui/src/index.ts`
  - `packages/ui/src/brand.test.ts`
  - `packages/ui/src/cn.ts`
  - `packages/ui/src/components/dialog/Dialog.tsx`
  - `apps/web/src/app/design-system/_catalog/registry.ts`
- **What to do:**
  1. Add `BRAND_DARK_COLORS` (all 12 `.dark` CSS-backed keys matching `BRAND_COLOR_CSS_VARS`), `BrandDarkColorKey`, and `hexToRgba(hex, alpha)` to `packages/ui/src/brand.ts`; re-export from `packages/ui/src/index.ts`.
  2. Add dark-token parity, dark WCAG AA contrast, and `hexToRgba` tests to `packages/ui/src/brand.test.ts`.
  3. Update `packages/ui/src/cn.ts` JSDoc `@example` from `text-red-500` to `text-foreground`.
  4. Add `// ds-allow: media-overlay — translucent dialog backdrop scrim` in `packages/ui/src/components/dialog/Dialog.tsx`.
  5. Register `BRAND_DARK_COLORS` and `hexToRgba` under `NON_VISUAL_EXPORTS` in `apps/web/src/app/design-system/_catalog/registry.ts`.
- **Verification:**
  - `pnpm --filter @idcr/ui test`
  - `pnpm --filter @idcr/web exec vitest run src/app/design-system/_catalog/registry.test.ts`
  - `pnpm type-check && pnpm lint`
- **Commit message:** `chore(ICR-244): add dark brand colors and hexToRgba to @idcr/ui`

## Checkpoint 2 — Remove hard-coded color literals across non-CSS surfaces & polish admin sign-in Google "G" mark

- **Files touched:**
  - `apps/admin/src/app/[locale]/(auth)/login/login-form.tsx`
  - `apps/admin/src/app/[locale]/(auth)/login/login-form.test.tsx`
  - `apps/admin/src/templates/password-reset.template.ts`
  - `apps/admin/src/templates/password-reset.template.test.ts`
  - `apps/admin/src/service/content/sermons/pdf-html.ts`
  - `apps/admin/src/service/content/sermons/pdf-html.test.ts`
  - `apps/admin/src/lib/pwa/offline-html.ts`
  - `apps/admin/src/lib/pwa/offline-html.test.ts`
  - `apps/admin/src/app/manifest.ts`
  - `apps/admin/src/app/manifest.test.ts`
  - `apps/admin/src/app/[locale]/layout.tsx`
  - `apps/admin/src/app/[locale]/layout.metadata.test.ts`
  - `apps/web/src/app/manifest.ts`
  - `apps/web/src/app/manifest.test.ts`
  - `apps/web/src/app/[locale]/layout.tsx`
  - `apps/web/src/app/[locale]/layout.metadata.test.ts`
  - `apps/web/src/utils/predica/featuredCard.ts`
  - `apps/web/src/utils/predica/featuredCard.test.ts`
  - `.claude/scripts/predica/build-predica-featured.mjs`
  - `apps/web/src/templates/contact-form.template.ts`
  - `apps/web/src/templates/broadcast.template.ts`
  - `apps/web/src/templates/templates.brand.test.ts`
- **What to do:**
  1. Add `GoogleMark` (`aria-hidden="true"`, `focusable="false"`, four official Google hex paths annotated with `// ds-allow: brand-mark — official Google "G" mark`) inside the outline Google `Button` in `login-form.tsx`, plus a unit test in `login-form.test.tsx`.
  2. Migrate `password-reset.template.ts`, `pdf-html.ts`, `offline-html.ts`, both `manifest.ts`, both `[locale]/layout.tsx`, `featuredCard.ts` (+ `.claude/scripts/predica/build-predica-featured.mjs`), `contact-form.template.ts`, and `broadcast.template.ts` to derive every color and font stack from `BRAND_COLORS`, `BRAND_DARK_COLORS`, `hexToRgba`, and `BRAND_FONTS`.
  3. Update all corresponding unit tests to assert brand-token usage and zero legacy hex/HSL/`rgba`/banned-font literals.
- **Verification:**
  - `pnpm --filter @idcr/admin exec vitest run src/app/\[locale\]/\(auth\)/login/login-form.test.tsx src/templates/password-reset.template.test.ts src/service/content/sermons/pdf-html.test.ts src/lib/pwa/offline-html.test.ts src/app/manifest.test.ts src/app/\[locale\]/layout.metadata.test.ts`
  - `pnpm --filter @idcr/web exec vitest run src/app/manifest.test.ts src/app/\[locale\]/layout.metadata.test.ts src/utils/predica/featuredCard.test.ts src/utils/predica/brand.parity.test.ts src/templates/templates.brand.test.ts`
  - `pnpm predica:smoke`
  - **Rendered output inspection (AC 8):** Render `buildPasswordResetEmail` (es-AR) and `buildSelfContainedPdfHtml` (es-AR) in headless Chromium (`@playwright/test`) to PNGs under `/tmp/icr-244-inspect/`, visually inspect both images to confirm light-only surfaces in the current `#0059B3`/`#0F1729`/`#FFFFFF` brand palette and Outfit/Playfair typography, then delete `/tmp/icr-244-inspect/`.
  - `pnpm type-check && pnpm lint`
- **Commit message:** `chore(ICR-244): derive non-CSS colors from brand tokens and add Google sign-in mark`

## Checkpoint 3 — Tailwind `@source not` exclusion, cross-tree design-system guardrails, `verify:design-system` & built-CSS check

- **Files touched:**
  - `apps/web/src/app/globals.css`
  - `apps/admin/src/app/globals.css`
  - `apps/web/src/components/features/blog-post-details/ShareButton.tsx`
  - `apps/web/src/components/features/our-mission-cta/OurMissionCta.tsx`
  - `apps/web/src/components/features/photo-grid/PhotoGrid.tsx`
  - `apps/web/src/components/shared/language-switcher/LanguageSwitcher.tsx`
  - `apps/web/src/components/shared/navbar/Navbar.tsx`
  - `packages/ui/src/design-tokens.test.ts`
  - `apps/web/src/design-tokens.test.ts`
  - `apps/admin/src/design-tokens.test.ts`
  - `scripts/verify-built-css.mjs`
  - `apps/web/scripts/verify-built-css.test.mjs`
  - `package.json`
- **What to do:**
  1. Add `@source not "../../../../packages/ui/**/*.{test,spec}.{ts,tsx}";` and `@source not "../../../../packages/ui/src/test-utils";` to both `globals.css` files.
  2. Annotate the documented media-overlay lines in `ShareButton.tsx`, `OurMissionCta.tsx`, `PhotoGrid.tsx`, `LanguageSwitcher.tsx`, and `Navbar.tsx` with `ds-allow: media-overlay — <reason>`.
  3. Upgrade `packages/ui/src/design-tokens.test.ts` (full `packages/ui/src` `next-intl` scan incl. `theme/` and `fonts.ts` [AC 2], `text-destructive`, raw palette, bare white/black, arbitrary color, arbitrary font size, color literals outside `brand.ts`).
  4. Upgrade `apps/web/src/design-tokens.test.ts` and `apps/admin/src/design-tokens.test.ts` (`// @vitest-environment node`, 6-line `globals.css` check, real `@tailwindcss/postcss` compile check asserting `.z-modal` present and zero `.z-50`/`.shadow-black\/20`/`.z-\d+`, cross-tree raw palette / bare white-black / arbitrary color / arbitrary font size / color literals with `ds-allow:`, and dynamic duplicate-primitive check against `@idcr/ui` + `@idcr/ui/theme`).
  5. Create `scripts/verify-built-css.mjs` (post-build `.next/static/**/*.css` check for both apps) + unit test `apps/web/scripts/verify-built-css.test.mjs`.
  6. Wire `verify:design-system` into root `package.json`, add `pnpm verify:design-system` to `test:local`, and add `node scripts/verify-built-css.mjs` to `build:local` (zero changes to `.github/workflows/*.yml`).
- **Verification (including all required mutation checks, verified failing then reverted):**
  1. `pnpm verify:design-system` passes cleanly.
  2. Mutation check (AC 2): temporarily add `import { useTranslations } from "next-intl";` to `packages/ui/src/theme/ThemeToggle.tsx` → confirm `pnpm verify:design-system` fails → revert.
  3. Mutation check (AC 3): temporarily introduce (a) `text-destructive` in an app component, (b) drop `@source` in `globals.css`, (c) alter a `:root` value in `packages/ui/src/tokens.css` vs `styles.css` → confirm each makes `pnpm verify:design-system` fail → revert.
  4. Mutation check (AC 6): temporarily introduce one of each — raw palette (`text-blue-600`), unmarked bare white/black (`bg-white`), unmarked arbitrary color (`bg-[#123456]`), arbitrary font size (`text-[13px]`), and a local duplicate of an `@idcr/ui` primitive (`apps/web/src/components/ui/badge/Badge.tsx`) → confirm each makes `pnpm verify:design-system` fail → revert.
  5. Mutation check (AC 7): temporarily add a raw hex literal (`#123456`) in an email template or PDF generator → confirm `pnpm verify:design-system` fails → revert.
  6. Mutation check (AC 10): temporarily remove the `@source not` lines from `apps/web/src/app/globals.css` → confirm `pnpm verify:design-system` fails on `.z-50` → revert.
  7. Confirm `git status` shows no stray mutation edits; run `pnpm type-check && pnpm lint`.
- **Commit message:** `chore(ICR-244): add design-system local guardrails and exclude ui tests from Tailwind scan`

## Checkpoint 4 — Refresh living docs, written rules, PR template, yoke config notes, changeset & lessons

- **Files touched:**
  - `docs/architecture/design-system.md`
  - `docs/architecture/monorepo-packages.md`
  - `docs/architecture/local-checks.md`
  - `docs/architecture/code-patterns-and-conventions.md`
  - `CLAUDE.md`
  - `.github/PULL_REQUEST_TEMPLATE.md`
  - `yoke.config.json`
  - `.changeset/icr-244-design-system-guardrails.md`
  - `<mainRepoRoot>/tasks/lessons.md` _(gitignored; never committed)_
- **What to do:**
  1. Refresh `docs/architecture/design-system.md` (remove all stale July 2026 claims; document shipped 30-primitive catalog, pointer-aware hit targets, web dark mode, brand tokens, `ds-allow:` convention, Google "G" mark exception, and §11 local guardrails).
  2. Update `docs/architecture/monorepo-packages.md`, `docs/architecture/local-checks.md`, `docs/architecture/code-patterns-and-conventions.md`, `CLAUDE.md`, `.github/PULL_REQUEST_TEMPLATE.md`, and `yoke.config.json` (`commandsNote` & `_monorepoNote`) with the "design system first" rule and `verify:design-system` / `verify-built-css.mjs` entries.
  3. Add `.changeset/icr-244-design-system-guardrails.md` (`"@idcr/ui": minor`).
  4. Record any lesson (or nothing-learned note) in `<mainRepoRoot>/tasks/lessons.md` (gitignored, per canon rule 15).
- **Verification:**
  - Verify `docs/architecture/design-system.md` contains zero stale `"packages/ui has zero components"` or unshipped-migration claims.
  - Validate `yoke.config.json` is valid JSON and passes `workflow-triggers.test.ts` (zero automatic workflow triggers).
  - `pnpm format:check` (or `pnpm prettier --check` on changed markdown/json/css files).
- **Commit message:** `docs(ICR-244): refresh design-system docs, project rules, PR template and changeset`

## Checkpoint 5 — Full local verification & post-build CSS / visual E2E checks

- **Files touched:** None (verification checkpoint; fix any surfaced issue before gating).
- **Verification:**
  - `pnpm type-check`
  - `pnpm lint`
  - `pnpm test:local` (runs `turbo run test`, `pnpm verify:design-system`, `assert-review-posted.test.sh`, `pnpm predica:smoke`)
  - `pnpm build:local` (runs `turbo run build`, `node scripts/verify-built-css.mjs` proving zero `.z-50` in both apps' real `.next/static/**/*.css`, `pnpm --filter @idcr/admin verify:trace`, and `pnpm design-system:check` catalog screenshot + axe E2E suite in Docker)
  - Note: AC 5 live browser QA of the Google "G" mark in light and dark modes runs on `previewAdmin` during pre-merge/post-merge acceptance QA.
- **Commit message:** _(no commit if green)_
