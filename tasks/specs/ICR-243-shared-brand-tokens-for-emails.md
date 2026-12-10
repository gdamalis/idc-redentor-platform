# ICR-243: Shared brand tokens for emails, sermon PDFs & featured cards

## Acceptance criteria reading

1. **AC1 — `@idcr/ui` exports `BRAND_COLORS` and `BRAND_FONTS`, backed by a Vitest test asserting exact hex↔HSL parity against `packages/ui/src/tokens.css`.**
   - Add `packages/ui/src/brand.ts` (RSC-safe, zero `"use client"` directive, pure `as const` maps, no classes, no enums) and re-export `BRAND_COLORS`, `BRAND_FONTS`, `BRAND_COLOR_CSS_VARS`, `type BrandColorKey`, and `type BrandFontKey` from `packages/ui/src/index.ts`.
   - Keep `packages/ui/package.json` `"sideEffects": ["./src/tokens.css"]` unchanged so Next.js tree-shaking and `packages/ui/src/design-tokens.test.ts` stay intact, and do not modify `packages/ui/src/tokens.css` (preserving `verify-artifacts.mjs` parity with `tasks/specs/design-system/styles.css`).
   - **`BRAND_COLORS`** (uppercase 6-digit hex, exact rounded sRGB conversion of `:root` light-mode HSL in `packages/ui/src/tokens.css`, plus the single documented print/editorial accent `terracotta`):

     | Key                   | Hex       | Source in `packages/ui/src/tokens.css` (`:root`) | Notes                                                                                       |
     | --------------------- | --------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
     | `primary`             | `#0059B3` | `--primary: 210 100% 35%`                        | Brand blue (6.82:1 on `card`, 6.52:1 w/ `primaryForeground`)                                |
     | `primaryForeground`   | `#F8FAFC` | `--primary-foreground: 210 40% 98%`              | Text on `primary` buttons & headers (6.52:1)                                                |
     | `secondary`           | `#EDE7DE` | `--secondary: 35 30% 90%`                        | Warm sand                                                                                   |
     | `secondaryForeground` | `#1C1917` | `--secondary-foreground: 24 10% 10%`             | Text on `secondary` (14.23:1)                                                               |
     | `foreground`          | `#0F1729` | `--foreground: 222 47% 11%`                      | Primary ink (17.87:1 on `card`, 17.10:1 on `background`)                                    |
     | `background`          | `#F9FAFB` | `--background: 210 20% 98%`                      | Outer email canvas / page background                                                        |
     | `card`                | `#FFFFFF` | `--card: 0 0% 100%`                              | Email card & print PDF white page                                                           |
     | `muted`               | `#F1F5F9` | `--muted: 210 40% 96.1%`                         | Tinted email footer & contact message box                                                   |
     | `mutedForeground`     | `#64748B` | `--muted-foreground: 215.4 16.3% 46.9%`          | Muted text on `card` (4.76:1) / `background` (4.55:1); **not** AA on `muted` (4.34:1)       |
     | `subtleForeground`    | `#5A687D` | `--status-inactive-fg: 215.4 16.3% 42%`          | AA-safe muted text on opaque `muted` (5.17:1) & `card` (5.66:1), per `design-system.md §3c` |
     | `border`              | `#E2E8F0` | `--border: 214.3 31.8% 91.4%`                    | Hairline rules & card borders                                                               |
     | `gold`                | `#AA7E41` | `--gold: 35 45% 46%`                             | Graphical accent (3.64:1 on `card`, WCAG 1.4.11)                                            |
     | `terracotta`          | `#C05A2A` | _(print/editorial-only — not in `tokens.css`)_   | Decorative accent for sermon PDF blockquote rule & featured-card bar                        |

   - **`BRAND_COLOR_CSS_VARS`**: typed `as const` map pairing every CSS-backed key in `BRAND_COLORS` to its exact `:root` custom property name in `tokens.css`. `packages/ui/src/brand.test.ts` asserts that every key of `BRAND_COLORS` is either verified via `BRAND_COLOR_CSS_VARS` against live `:root` HSL in `tokens.css` or explicitly listed in the single-item print-only allowlist (`["terracotta"]`), preventing unverified hex drift.
   - **`BRAND_FONTS`** (single-quoted font family names only so interpolation works safely inside both `<style>` blocks and inline `style="..."` HTML attributes; zero `"Trebuchet MS"`, `Inter`, or `Roboto`):
     - `sans`: `"'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"`
     - `serif`: `"'Playfair Display', Georgia, 'Times New Roman', serif"`
     - `systemSans`: `"-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"`
     - `systemSerif`: `"Georgia, 'Times New Roman', serif"`

2. **AC2 — All four email templates (`broadcast`, `post-notification`, `contact-form`, `invite`) consume `@idcr/ui` brand tokens; zero occurrences of `#2563EB` or `"Trebuchet MS"` remain.**
   - **`apps/web/src/templates/broadcast.template.ts`**:
     - Import `{ BRAND_COLORS, BRAND_FONTS, LOGO } from "@idcr/ui"`.
     - `body`: `font-family: ${BRAND_FONTS.sans}`, `color: ${BRAND_COLORS.foreground}`, `background: ${BRAND_COLORS.background}` (17.10:1).
     - `.email-container`: `background: ${BRAND_COLORS.card}`, `border: 1px solid ${BRAND_COLORS.border}`.
     - `.email-header`: `background: ${BRAND_COLORS.primary}` (`#0059B3`), `color: ${BRAND_COLORS.primaryForeground}` (`#F8FAFC`, 6.52:1 for `alt` text when images are blocked), and swap logo from `LOGO.default` (blue wordmark on transparent — illegible on `#0059B3`) to `LOGO.light` (white wordmark on transparent).
     - `.email-content`: `color: ${BRAND_COLORS.foreground}` (17.87:1); `.email-content a`: `color: ${BRAND_COLORS.primary}` (6.82:1).
     - `.email-footer`: `background: ${BRAND_COLORS.muted}` (`#F1F5F9`), `border-top: 1px solid ${BRAND_COLORS.border}`, `color: ${BRAND_COLORS.subtleForeground}` (`#5A687D`, **5.17:1** ≥ 4.5:1 AA); `.email-footer a`: `color: ${BRAND_COLORS.primary}` (`#0059B3`, **6.22:1** ≥ 4.5:1 AA).
   - **`apps/web/src/templates/post-notification.template.ts`**:
     - Import `{ BRAND_COLORS, BRAND_FONTS } from "@idcr/ui"`.
     - `<h1>`: `font-family:${BRAND_FONTS.serif}`, `color:${BRAND_COLORS.foreground}` (17.87:1).
     - `<p>` excerpt: `font-family:${BRAND_FONTS.sans}`, `color:${BRAND_COLORS.foreground}` (17.87:1).
     - `<a href="{{ctaUrl}}">` CTA button: `background:${BRAND_COLORS.primary}`, `color:${BRAND_COLORS.primaryForeground}`, `font-family:${BRAND_FONTS.sans}` (**6.52:1**).
   - **`apps/web/src/templates/contact-form.template.ts`**:
     - Import `{ BRAND_COLORS, BRAND_FONTS, LOGO } from "@idcr/ui"`.
     - Align `body`, `.email-container`, `.email-header` (using `BRAND_COLORS.primary`, `BRAND_COLORS.primaryForeground`, and `LOGO.light`), `h1` (`BRAND_FONTS.serif`, `BRAND_COLORS.foreground`), `h3`, `a` (`BRAND_COLORS.primary`), `.field-label` (`BRAND_COLORS.subtleForeground`, **5.66:1** on `card`), `.message-box` (`BRAND_COLORS.muted` bg, `BRAND_COLORS.border` border, `BRAND_COLORS.foreground` text — **16.32:1**), and `.email-footer` (`BRAND_COLORS.muted` bg, `BRAND_COLORS.subtleForeground` text — **5.17:1**).
   - **`apps/admin/src/templates/invite.template.ts`**:
     - Import `{ BRAND_COLORS, BRAND_FONTS } from "@idcr/ui"`.
     - Outer wrapper: `font-family:${BRAND_FONTS.sans}`, `background:${BRAND_COLORS.card}`, `color:${BRAND_COLORS.foreground}`.
     - `<h1>`: `font-family:${BRAND_FONTS.serif}`, `color:${BRAND_COLORS.foreground}` (17.87:1).
     - Body `<p>`: `color:${BRAND_COLORS.foreground}` (17.87:1).
     - CTA `<a>`: `background:${BRAND_COLORS.primary}`, `color:${BRAND_COLORS.primaryForeground}` (**6.52:1**).
     - `expiryNote`: `color:${BRAND_COLORS.subtleForeground}` (**5.66:1** on `card`, replacing old `#777` which failed AA at 4.48:1).
     - `footer`: `color:${BRAND_COLORS.mutedForeground}`, `border-top:1px solid ${BRAND_COLORS.border}` (**4.76:1** on `card`, replacing old `#999` which failed AA at 2.85:1).
   - Zero occurrences of `#2563EB`, `"Trebuchet MS"`, `#777`, or `#999` remain in any of the four scoped templates.

3. **AC3 — `apps/web/src/utils/predica/helpers.ts` and `featuredCard.ts` consume `@idcr/ui` brand tokens; existing predica PDF/card tests and smoke checks pass.**
   - **`apps/web/src/utils/predica/helpers.ts`**:
     - Import `{ BRAND_COLORS, BRAND_FONTS } from "@idcr/ui"`.
     - Interpolate `:root` CSS variables directly from `BRAND_COLORS` (`--color-primary: ${BRAND_COLORS.primary}`, `--color-sand: ${BRAND_COLORS.secondary}`, `--color-slate: ${BRAND_COLORS.foreground}`, `--color-bg: ${BRAND_COLORS.card}`, `--color-muted: ${BRAND_COLORS.mutedForeground}`, `--color-border: ${BRAND_COLORS.border}`, `--color-accent: ${BRAND_COLORS.terracotta}`) — keeping white `#FFFFFF` page background (`helpers.test.ts:149`), layout, and print legibility intact (`primary` on `card`: 6.82:1; `foreground` on `card`: 17.87:1; `mutedForeground` on `card`: 4.76:1).
     - Interpolate `font-family` rules from `${BRAND_FONTS.sans}` and `${BRAND_FONTS.serif}`.
   - **`apps/web/src/utils/predica/featuredCard.ts`**:
     - Import `{ BRAND_COLORS, BRAND_FONTS } from "@idcr/ui"`.
     - Derive exported `BRAND` directly from `BRAND_COLORS` (`primary`, `sand: secondary`, `slate: foreground`, `bg: background`, `muted: mutedForeground`, `border`, `accent: terracotta`).
     - Add a pure `hexToRgba(hex, alpha)` helper so `.bg--fallback` derives `rgba(0, 89, 179, 0.55)` and gradient endpoints from `BRAND.primary` and `BRAND.slate` — zero hardcoded `#0070B3` or `rgba(0, 112, 179, …)` remaining.
     - Interpolate `font-family` rules from `${BRAND_FONTS.sans}` and `${BRAND_FONTS.serif}` and white overlay text from `${BRAND_COLORS.card}`.
   - **Standalone Node ESM twins (`.claude/scripts/predica/build-predica-pdf.mjs` and `.claude/scripts/predica/build-predica-featured.mjs`)**:
     - Because plain `.mjs` scripts run directly under Node without TS transpilation (`docs/architecture/monorepo-packages.md §1`), sync their mirrored palette constants, `.bg--fallback` gradient, and font stacks verbatim with `helpers.ts` and `featuredCard.ts`, and lock them with a Vitest TS↔`.mjs` parity test (`apps/web/src/utils/predica/brand.parity.test.ts`).
   - Update `apps/web/src/utils/predica/featuredCard.test.ts` (lines 165–170) to assert the canonical `@idcr/ui` hexes (`#0059B3`, `#EDE7DE`, `#0F1729`) rather than the legacy `#0070B3` / `#EBE2D6` values.
   - `pnpm predica:smoke` passes cleanly.

4. **AC4 — Rendered HTML/PDF visual smoke check confirms crisp typography, brand blue primary (`#0059B3`), and WCAG AA text contrast on email headers/buttons and sermon PDFs.**
   - Headless Playwright visual smoke check renders:
     - All four email templates (`broadcast`, `post-notification` inside `broadcast`, `contact-form`, `invite`) in Chromium via `page.setContent(...)`, confirming computed header/CTA background `rgb(0, 89, 179)` (`#0059B3`), crisp typography (no `Trebuchet MS`), visible `LOGO.light` on blue header, and WCAG AA contrast (`>= 4.5:1`) on header/CTA/body/footer elements.
     - Sermon PDF cover (`node .claude/scripts/predica/build-predica-pdf.mjs ... --screenshot`) and featured card (`build-predica-featured.mjs ... --no-ai`), confirming `#0059B3` headings/gradient, `Playfair Display` + `Outfit` typography, white PDF background, and legible contrast.
   - Live dual-app preview QA (`preview` for `apps/web` and `previewAdmin` for `apps/admin`, required because `packages/**` compiles into both apps per `yoke.config.json`) confirms zero build/CSS/console regressions and that `/assets/img/redentor_logo_light.png` resolves `200 OK` on `preview`.

5. **AC5 — `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` are green, with a Changesets patch for `@idcr/ui`.**
   - Add `.changeset/icr-243-shared-brand-tokens-for-emails.md` with `"@idcr/ui": patch` (automatically cascades a `patch` bump to `@idcr/web` and `@idcr/admin` via `updateInternalDependencies: "patch"`).

---

## Files to add or change, and tests

### Production files

**1. `@idcr/ui` shared brand token module:**

- `packages/ui/src/brand.ts` _(new)_ — exports `BRAND_COLORS`, `BRAND_COLOR_CSS_VARS`, `BRAND_FONTS`, `type BrandColorKey`, `type BrandFontKey` (RSC-safe, zero `"use client"`, pure `as const` maps).
- `packages/ui/src/index.ts` — re-export `BRAND_COLORS`, `BRAND_COLOR_CSS_VARS`, `BRAND_FONTS`, `type BrandColorKey`, `type BrandFontKey`.

**2. Scoped email templates (4 files):**

- `apps/web/src/templates/broadcast.template.ts` — consume `BRAND_COLORS`, `BRAND_FONTS`, and `LOGO.light`; align header (`#0059B3`), card, body, and AA-passing footer (`#5A687D` on `#F1F5F9`, `#0059B3` link).
- `apps/web/src/templates/post-notification.template.ts` — consume `BRAND_COLORS` and `BRAND_FONTS`; align heading, excerpt, and `#0059B3` CTA button.
- `apps/web/src/templates/contact-form.template.ts` — consume `BRAND_COLORS`, `BRAND_FONTS`, and `LOGO.light`; align header, typography, field labels, message box, links, and footer.
- `apps/admin/src/templates/invite.template.ts` — consume `BRAND_COLORS` and `BRAND_FONTS`; align typography, `#0059B3` CTA button, and AA-passing expiry/footer copy.

**3. Sermon PDF & featured-card generators (+ `.mjs` runtime twins):**

- `apps/web/src/utils/predica/helpers.ts` — import `BRAND_COLORS` and `BRAND_FONTS` from `@idcr/ui` for `:root` CSS palette and font stacks.
- `apps/web/src/utils/predica/featuredCard.ts` — import `BRAND_COLORS` and `BRAND_FONTS` from `@idcr/ui`, derive `BRAND` from `BRAND_COLORS`, add pure `hexToRgba()` for `.bg--fallback`, replace hardcoded `#0070B3`/`rgba(0,112,179,…)` and font stacks.
- `.claude/scripts/predica/build-predica-pdf.mjs` — sync mirrored `:root` hexes, docblock comment, and font stacks verbatim with `helpers.ts`.
- `.claude/scripts/predica/build-predica-featured.mjs` — sync mirrored `BRAND` hexes, `.bg--fallback` gradient, and font stacks verbatim with `featuredCard.ts`.

**4. Changeset & documentation:**

- `.changeset/icr-243-shared-brand-tokens-for-emails.md` _(new)_ — `"@idcr/ui": patch`.
- `docs/architecture/design-system.md`
- `docs/architecture/monorepo-packages.md`
- `docs/architecture/forms-and-email.md`
- `CLAUDE.md`

### Tests, and how each fails on the old code

- **`packages/ui/src/brand.test.ts`** _(new, `// @vitest-environment node`)_ — parses `:root` declarations from `packages/ui/src/tokens.css`, converts each HSL triplet in `BRAND_COLOR_CSS_VARS` to rounded uppercase `#RRGGBB`, and asserts exact equality with `BRAND_COLORS`; asserts every key in `BRAND_COLORS` is covered by `BRAND_COLOR_CSS_VARS` or the documented `terracotta` print-only exception; asserts `BRAND_FONTS` contains `Outfit` / `Playfair Display`, clean system fallbacks, zero double quotes, and zero `Trebuchet MS` / `Inter` / `Roboto`; and asserts WCAG 2.x AA contrast (`>= 4.5:1` text, `>= 3.0:1` graphical `gold`) on all email/PDF hex pairs. _Fails on old code:_ `packages/ui/src/brand.ts` and the `@idcr/ui` `BRAND_COLORS` / `BRAND_FONTS` exports do not exist.
- **`packages/ui/src/design-tokens.test.ts`** _(expanded)_ — adds `packages/ui/src/brand.ts` to the RSC-safe file assertion (no `"use client"` directive), while keeping `sideEffects: ["./src/tokens.css"]` intact. _Fails on old code:_ `packages/ui/src/brand.ts` does not exist.
- **`apps/web/src/templates/templates.brand.test.ts`** _(new)_ — renders `broadcast`, `post-notification`, and `contact-form` templates and asserts every rendered HTML string uses `BRAND_COLORS.primary` (`#0059B3`), `BRAND_COLORS.primaryForeground` (`#F8FAFC`), `BRAND_COLORS.foreground` (`#0F1729`), `BRAND_COLORS.subtleForeground` (`#5A687D`) on `BRAND_COLORS.muted` (`#F1F5F9`) footers, `BRAND_FONTS.sans` / `BRAND_FONTS.serif`, and `LOGO.light` in email headers, with zero occurrences of `#2563EB`, `"Trebuchet MS"`, or legacy `#6b7280`/`#333`/`#f9f9f9` colors. _Fails on old code:_ all three templates hardcode `#2563EB`, `"Trebuchet MS"`, `LOGO.default`, and legacy grays.
- **`apps/admin/src/templates/invite.template.test.ts`** _(expanded)_ — asserts `buildInviteEmail` output in both locales uses `BRAND_COLORS.primary` (`#0059B3`), `BRAND_COLORS.primaryForeground` (`#F8FAFC`), `BRAND_COLORS.foreground` (`#0F1729`), `BRAND_COLORS.subtleForeground` (`#5A687D`), `BRAND_COLORS.mutedForeground` (`#64748B`), and `BRAND_FONTS.sans` / `BRAND_FONTS.serif`, with zero occurrences of `#2563EB`, `#777`, `#999`, or `"Trebuchet MS"`. _Fails on old code:_ `invite.template.ts` hardcodes `#2563EB`, `#777`, `#999`, and raw `Arial,Helvetica,sans-serif`.
- **`apps/web/src/utils/predica/helpers.test.ts`** _(expanded)_ — adds assertions that `buildPdfHtml` emits `BRAND_COLORS.primary` (`#0059B3`), `BRAND_COLORS.secondary` (`#EDE7DE`), `BRAND_COLORS.mutedForeground` (`#64748B`), `BRAND_COLORS.terracotta` (`#C05A2A`), and `BRAND_FONTS.sans` / `BRAND_FONTS.serif`, with zero occurrences of `#0070B3`, `#EBE2D6`, or `#647488`. _Fails on old code:_ `helpers.ts` hardcodes `#0070B3`, `#EBE2D6`, and `#647488`.
- **`apps/web/src/utils/predica/featuredCard.test.ts`** _(updated & expanded)_ — updates the palette hex assertion on `composeImageBrief` to expect `BRAND_COLORS.primary` (`#0059B3`), `BRAND_COLORS.secondary` (`#EDE7DE`), and `BRAND_COLORS.foreground` (`#0F1729`), and adds assertions on `buildFeaturedCardHtml` verifying `.bg--fallback` uses `rgba(0, 89, 179, 0.55)` + `#0059B3`, font stacks match `BRAND_FONTS`, and zero occurrences of `#0070B3`, `rgba(0, 112, 179`, or `#EBE2D6` remain. _Fails on old code:_ `featuredCard.ts` hardcodes `#0070B3`, `rgba(0, 112, 179, 0.55)`, and `#EBE2D6`.
- **`apps/web/src/utils/predica/brand.parity.test.ts`** _(new, `// @vitest-environment node`)_ — spawns Node ESM (mirroring `voiceProfile.parity.test.ts`) to call `buildPdfHtml` in `.claude/scripts/predica/build-predica-pdf.mjs` and `composeImageBrief` / `buildFeaturedCardHtml` in `.claude/scripts/predica/build-predica-featured.mjs` and asserts exact HTML/brief parity with `helpers.ts` and `featuredCard.ts` (including `#0059B3`, `#EDE7DE`, `rgba(0, 89, 179, 0.55)`, and `BRAND_FONTS`). _Fails on old code:_ `.mjs` scripts emit `#0070B3`, `#EBE2D6`, `#647488`, and legacy font strings, diverging from the updated TS modules.

---

## Assumptions

1. **Exact `:root` HSL conversions (`#F9FAFB` for `background`, `#0F1729` for `foreground`, `#EDE7DE` for `secondary`) take precedence over approximate hexes in ticket prose (`#F8FAFC`, `#0F172A`).** Settled by AC 1 ("exact hex↔HSL parity against `packages/ui/src/tokens.css`"), Scope 1 ("exact hex values derived from `packages/ui/src/tokens.css`"), and `docs/product/owner-brief.md` (ICR-22: `#f9fafb / #0059b3 from @idcr/ui/tokens.css`).
2. **Terracotta (`#C05A2A`) is retained in `BRAND_COLORS` as the sole documented non-CSS print/editorial accent.** Settled by Scope 1 ("plus the documented print/editorial terracotta accent if retained") and Scope 3 ("keeping existing layout and print legibility intact" — sermon PDF blockquote accent rule and featured-card bar).
3. **Email footers on `BRAND_COLORS.muted` (`#F1F5F9`) use `BRAND_COLORS.subtleForeground` (`#5A687D`, derived from `:root --status-inactive-fg`) instead of `mutedForeground` (`#64748B`).** Settled by Scope 2 (WCAG AA contrast on footers) and `docs/architecture/design-system.md §3c`, which already established that `--muted-foreground` on opaque `--muted` is 4.34:1 (fails AA) while `--status-inactive-fg` on `--muted` is 5.17:1 (passes AA).
4. **Email headers with `#0059B3` primary-blue background (`broadcast.template.ts`, `contact-form.template.ts`) use `LOGO.light` instead of `LOGO.default`.** Settled by AC 4 (WCAG AA contrast on email headers) and direct inspection of `apps/web/public/assets/img/redentor_logo.png` (blue wordmark on transparent background, illegible on `#0059B3`) vs. `redentor_logo_light.png` (white wordmark on transparent background, used over dark/colored surfaces in `Navbar.tsx` and `featuredCard.ts`).
5. **`.claude/scripts/predica/build-predica-{pdf,featured}.mjs` are synced with `helpers.ts` and `featuredCard.ts`, while unlisted stray files (`apps/admin/src/templates/password-reset.template.ts`, `apps/admin/src/service/content/sermons/pdf-html.ts`, `.claude/scripts/predica/build-predica-segment-pdf.mjs`) stay out of scope.** Settled by AC 3–4 (`pnpm predica:smoke` and rendered sermon PDFs run `build-predica-{pdf,featured}.mjs`, which `helpers.ts`/`featuredCard.ts` explicitly document as hand-synced twins) and `06-autonomous-runner.md` ("never widen scope"; Scope §2–§3 explicitly enumerates the four templates and two predica modules, and `apps/admin/src/service/**` is a separate sensitive path). Those three files are left untouched as follow-up observations.
6. **`BRAND_FONTS` uses single-quoted family names only and excludes `Inter`/`Roboto`.** Settled by inline HTML `style="font-family:…"` attribute safety in `post-notification.template.ts` / `invite.template.ts` and `docs/architecture/design-system.md §1` (design-system gate bans `Inter` and `Roboto`).
7. **Changeset bump is `patch` for `@idcr/ui`.** Settled explicitly by AC 5 ("with a Changesets patch for `@idcr/ui`"), which cascades a `patch` to `@idcr/web` and `@idcr/admin` via `.changeset/config.json` (`updateInternalDependencies: "patch"`).

---

## Documents to update

- `docs/architecture/design-system.md` — update §2 (note `packages/ui/src/brand.ts` as the non-CSS hex/font mirror with automated `:root` HSL parity via `brand.test.ts`), §3c (add the verified email/PDF contrast pairs including `subtleForeground` on `muted` 5.17:1), and §4 (add `BRAND_COLORS` / `BRAND_FONTS` to the `@idcr/ui` diagram and "Current reality").
- `docs/architecture/monorepo-packages.md` — update §1 (`packages/ui` exports to list `BRAND_COLORS`, `BRAND_COLOR_CSS_VARS`, `BRAND_FONTS` alongside `cn()`, `LOGO`, and the 20 UI primitives, noting RSC safety) and §5 (note email headers use `LOGO.light` over `#0059B3`).
- `docs/architecture/forms-and-email.md` — update `## Template engine` and `### Template` (under Broadcast engine) to document that `contact-form`, `broadcast`, `post-notification` (`apps/web`), and `invite` (`apps/admin`) consume `BRAND_COLORS`, `BRAND_FONTS`, and `LOGO.light` from `@idcr/ui` with WCAG AA contrast.
- `CLAUDE.md` — update the `packages/ui` parenthetical in the Monorepo layout paragraph (`CLAUDE.md:13`) to include `BRAND_COLORS` and `BRAND_FONTS`.

---

## Production steps

### At release time

None.

### Not at release time

None.
