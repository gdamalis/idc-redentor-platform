# ICR-243 plan: shared brand tokens for emails, sermon PDFs & featured cards

Follows [ICR-243-shared-brand-tokens-for-emails.md](./ICR-243-shared-brand-tokens-for-emails.md). Every checkpoint runs inside the `ICR-243` worktree and keeps commits small, green, and conventional (`<= 100` char headers).

## 1. Add red tests for `@idcr/ui` brand tokens, email templates, and predica generators

- **Files touched:**
  - `packages/ui/src/brand.test.ts` _(new, `// @vitest-environment node`)_ — `:root` HSL↔hex parity check against `packages/ui/src/tokens.css`, exhaustiveness check (`BRAND_COLOR_CSS_VARS` + `terracotta`), font-stack hygiene (no double quotes, no `Trebuchet MS`/`Inter`/`Roboto`), and WCAG AA contrast assertions on all email/PDF hex pairs.
  - `packages/ui/src/design-tokens.test.ts` — add `packages/ui/src/brand.ts` to the RSC-safe assertion (`no "use client"`).
  - `apps/web/src/templates/templates.brand.test.ts` _(new)_ — asserts `broadcast`, `post-notification`, and `contact-form` consume `BRAND_COLORS`, `BRAND_FONTS`, and `LOGO.light` with zero `#2563EB` / `"Trebuchet MS"` / legacy gray literals.
  - `apps/admin/src/templates/invite.template.test.ts` — add assertions that `buildInviteEmail` uses `BRAND_COLORS` / `BRAND_FONTS` with zero `#2563EB` / `#777` / `#999` / `"Trebuchet MS"`.
  - `apps/web/src/utils/predica/helpers.test.ts` — add assertions that `buildPdfHtml` uses `BRAND_COLORS` (`#0059B3`, `#EDE7DE`, `#64748B`, `#C05A2A`) and `BRAND_FONTS`, with zero `#0070B3` / `#EBE2D6` / `#647488`.
  - `apps/web/src/utils/predica/featuredCard.test.ts` — update palette hex assertions (`#0059B3`, `#EDE7DE`, `#0F1729`) and assert `.bg--fallback` uses `rgba(0, 89, 179, 0.55)` and zero `#0070B3`.
  - `apps/web/src/utils/predica/brand.parity.test.ts` _(new, `// @vitest-environment node`)_ — verifies exact HTML/brief parity between `helpers.ts`/`featuredCard.ts` and `.claude/scripts/predica/build-predica-{pdf,featured}.mjs`.
- **Verification:**
  - Run `pnpm --filter @idcr/ui test`, `pnpm --filter @idcr/web test`, and `pnpm --filter @idcr/admin test` and confirm every new/updated test fails red on the old code.
- **Commit:** `test(ICR-243): add red tests for @idcr/ui brand tokens, email templates, and predica generators`

## 2. Export `BRAND_COLORS` and `BRAND_FONTS` from `@idcr/ui`

- **Files touched:**
  - `packages/ui/src/brand.ts` _(new)_ — pure `as const` `BRAND_COLORS`, `BRAND_COLOR_CSS_VARS`, `BRAND_FONTS`, and exported key types (`BrandColorKey`, `BrandFontKey`), RSC-safe (no `"use client"`).
  - `packages/ui/src/index.ts` — re-export `BRAND_COLORS`, `BRAND_COLOR_CSS_VARS`, `BRAND_FONTS`, `type BrandColorKey`, `type BrandFontKey`.
- **Verification:**
  - `pnpm --filter @idcr/ui test` passes 100% (including `brand.test.ts`, `tokens.test.ts`, and `design-tokens.test.ts`).
  - `pnpm --filter @idcr/ui type-check && pnpm --filter @idcr/ui lint` pass with zero errors or warnings.
- **Commit:** `feat(ICR-243): export BRAND_COLORS and BRAND_FONTS from @idcr/ui`

## 3. Align the four email templates in `apps/web` and `apps/admin`

- **Files touched:**
  - `apps/web/src/templates/broadcast.template.ts` — consume `BRAND_COLORS`, `BRAND_FONTS`, `LOGO.light`; `#0059B3` header, `#5A687D` on `#F1F5F9` footer (5.17:1 AA), `#0059B3` unsubscribe link (6.22:1 AA).
  - `apps/web/src/templates/post-notification.template.ts` — consume `BRAND_COLORS`, `BRAND_FONTS`; `#0059B3` CTA button with `#F8FAFC` text (6.52:1 AA), `Playfair Display` heading.
  - `apps/web/src/templates/contact-form.template.ts` — consume `BRAND_COLORS`, `BRAND_FONTS`, `LOGO.light`; align header, field labels, message box, links, and footer.
  - `apps/admin/src/templates/invite.template.ts` — consume `BRAND_COLORS`, `BRAND_FONTS`; `#0059B3` CTA button, AA-passing `#5A687D` expiry note (5.66:1) and `#64748B` footer (4.76:1).
- **Verification:**
  - `pnpm --filter @idcr/web test -- src/templates src/service/post-notification` passes 100%.
  - `pnpm --filter @idcr/admin test -- src/templates/invite.template.test.ts` passes 100%.
  - `pnpm --filter @idcr/web type-check && pnpm --filter @idcr/web lint` and `pnpm --filter @idcr/admin type-check && pnpm --filter @idcr/admin lint` pass.
  - Grep confirms zero occurrences of `#2563EB` or `"Trebuchet MS"` across the four scoped templates.
- **Commit:** `feat(ICR-243): align web and admin email templates to @idcr/ui brand tokens`

## 4. Align sermon PDF & featured-card generators and sync `.mjs` runtime twins

- **Files touched:**
  - `apps/web/src/utils/predica/helpers.ts` — consume `BRAND_COLORS` and `BRAND_FONTS` from `@idcr/ui`.
  - `apps/web/src/utils/predica/featuredCard.ts` — consume `BRAND_COLORS` and `BRAND_FONTS` from `@idcr/ui`, derive `BRAND` and `.bg--fallback` via pure `hexToRgba()`.
  - `.claude/scripts/predica/build-predica-pdf.mjs` — sync mirrored palette constants, docblock comment, and font stacks with `helpers.ts`.
  - `.claude/scripts/predica/build-predica-featured.mjs` — sync mirrored `BRAND`, `.bg--fallback`, and font stacks with `featuredCard.ts`.
- **Verification:**
  - `pnpm --filter @idcr/web test -- src/utils/predica` passes 100% (including `helpers.test.ts`, `featuredCard.test.ts`, and `brand.parity.test.ts`).
  - `pnpm predica:smoke` passes cleanly (renders `predica.es-AR.pdf`, `predica.en-US.pdf`, and `featured.png` via Playwright).
  - `pnpm --filter @idcr/web type-check && pnpm --filter @idcr/web lint` pass.
- **Commit:** `feat(ICR-243): align sermon PDF and featured-card generators to @idcr/ui brand tokens`

## 5. Documentation, lessons, and Changeset (before the first gate)

- **Files touched:**
  - `docs/architecture/design-system.md`
  - `docs/architecture/monorepo-packages.md`
  - `docs/architecture/forms-and-email.md`
  - `CLAUDE.md`
  - `.changeset/icr-243-shared-brand-tokens-for-emails.md` (`"@idcr/ui": patch`)
  - Note: `tasks/lessons.md` is gitignored; any reusable lesson uncovered during implementation is recorded via the runner's `brief-add` flow rather than committed.
- **Verification:**
  - `pnpm format:check` passes on all touched docs and changeset.
  - Verify `design-system.md`, `monorepo-packages.md`, `forms-and-email.md`, and `CLAUDE.md` accurately describe `BRAND_COLORS`, `BRAND_FONTS`, `LOGO.light` in email headers, and WCAG AA footer contrast.
- **Commit:** `docs(ICR-243): document @idcr/ui brand tokens and add patch changeset`

## 6. Full local verification and rendered HTML/PDF visual smoke check

- **Files touched:** none (verification checkpoint; any fixes land before proceeding).
- **Verification:**
  - Run full workspace verification gates from the worktree root:
    - `pnpm type-check`
    - `pnpm lint`
    - `pnpm test:local` (runs `turbo run test`, review-guard test, and `pnpm predica:smoke`)
    - `pnpm build:local`
  - Confirm `packages/ui/src/tokens.css` is untouched (`git diff origin/main -- packages/ui/src/tokens.css` is empty).
  - Rendered HTML/PDF visual & end-to-end acceptance QA (AC4) runs in the acceptance stage:
    - Playwright renders all four email templates (`broadcast`, `post-notification` wrapped in `broadcast`, `contact-form`, `invite`), sermon PDF cover (`build-predica-pdf.mjs --screenshot`), and featured card (`build-predica-featured.mjs --no-ai`), verifying computed `#0059B3` (`rgb(0, 89, 179)`), crisp font stacks, visible `LOGO.light`, and WCAG AA contrast (`>= 4.5:1`).
    - Dual-app preview QA against `preview` (`idc-redentor-web`) and `previewAdmin` (`idc-redentor-admin`) confirms zero build/CSS/console regressions and `200 OK` on `/assets/img/redentor_logo_light.png`.
- **Commit:** _(no commit if clean; fixup commit only if verification uncovers an issue)_
