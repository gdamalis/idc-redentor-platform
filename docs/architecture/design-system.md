# Design System — shared UI for `apps/web` + `apps/admin`

> **Purpose:** Living architecture reference for the shared design system across `apps/web` and
> `apps/admin` — the token contract, the 30 `@idcr/ui` primitives, the "design system first"
> boundary, non-CSS brand tokens, the live `/design-system` catalog (§10), and the automated local
> guardrails (§11).
> **Last reviewed:** 2026-12-24 (ICR-244).

## 1. What this is

> **Historical artifacts note (ICR-251).** The static HTML artifacts under
> `tasks/specs/design-system/` are kept as historical reference and are no longer expanded. The
> living visual reference is the `/design-system` page in `apps/web` (§10), which renders the real
> `@idcr/ui` components and is covered by screenshot and accessibility tests. `verify-artifacts.mjs`
> continues to run inside `pnpm verify:design-system` (§11) to guard `tokens.css` ↔ `styles.css`
> parity and contrast math.

The shared design system for both IDC Redentor products — the public website (`apps/web`) and the
Ministry Admin Panel (`apps/admin`). The original static artifacts (foundations, primitives,
screens) are repo-tracked at `tasks/specs/design-system/` and were published to a claude.ai/design
project named **"IDC Redentor · Design System"**.

**Do not confuse this with the pre-existing "IDC Redentor" Claude Design project.** That other
project is an **auto-synced mirror** of `apps/web` component code, driven by a sync manifest
(`_ds_sync.json`) — machine-generated and read-only.

Every static artifact links one shared `tasks/specs/design-system/styles.css`, renders **both
themes** as duplicated static HTML trees (`.preview` and `.preview.dark`, never a JS toggle), and
contains **no `<script>`**. The bundle is gated by `tasks/specs/design-system/verify-artifacts.mjs`
(wired into `pnpm verify:design-system` and `pnpm test:local`, §11; hosted GitHub workflows remain
manual-only per `docs/architecture/local-checks.md`). The script enforces `tokens.css` ↔
`styles.css` parity, static WCAG contrast completeness, banned patterns (gradients, emoji,
Inter/Roboto, missing `.dark` blocks except print-only `calendar-print-a4.html`), and rendered
headless-Chromium ≥44px non-overlapping hit targets on the artifacts.

## 2. The token contract

The palette lives in exactly one place: `packages/ui/src/tokens.css`. Both `apps/web/src/app/globals.css`
and `apps/admin/src/app/globals.css` are **byte-identical** — seven lines importing the shared
tokens and base layer, pointing Tailwind v4's class scanner at `@idcr/ui`, and excluding
`@idcr/ui`'s test files, `__tests__` directories, and `test-utils` so test-only utilities never
leak into production CSS (ICR-240, ICR-248, ICR-244; see §6):

```css
@import "tailwindcss";
@import "@idcr/ui/tokens.css";
@import "@idcr/ui/base.css";
@source "../../../../packages/ui";
@source not "../../../../packages/ui/**/*.{test,spec}.{ts,tsx,js,jsx,mjs,cjs}";
@source not "../../../../packages/ui/**/__tests__";
@source not "../../../../packages/ui/src/test-utils";
```

`base.css` holds the shared `@layer base` rules (ICR-248), including the reduce-motion rule (§4b).
`layers.ts` and `motion.ts` sit next to `brand.ts` as RSC-safe mirrors of the layer and duration
tokens. `apps/{admin,web}/src/design-tokens.test.ts` assert each `globals.css` is exactly these
seven lines and compile it via `@tailwindcss/postcss` to verify semantic classes are emitted with
zero leaked test-only utilities (§11).

**Non-CSS hex/font mirror (ICR-243, extended in ICR-244).** Email clients, PWA manifests,
`<meta name="theme-color">`, offline HTML, and headless-Chromium print/image templates cannot
evaluate Tailwind CSS custom properties (`hsl(var(--primary))`), so `packages/ui/src/brand.ts`
exports RSC-safe `as const` mirrors and helpers:

- `BRAND_COLORS` — uppercase 6-digit hexes derived from `:root` light-mode HSL in `tokens.css`
  (plus the single documented print/editorial accent `terracotta`).
- `BRAND_DARK_COLORS` — all 12 CSS-backed `.dark` keys matching `BRAND_COLOR_CSS_VARS`, parity- and
  WCAG AA contrast-tested against `.dark` in `tokens.css` (`packages/ui/src/brand.test.ts`).
- `BRAND_COLOR_CSS_VARS` — mapping from brand keys to their `tokens.css` custom property names.
- `BRAND_FONTS` — single-quoted `Outfit` / `Playfair Display` stacks plus system fallbacks, safe
  inside inline `style="..."` HTML attributes (bans `Inter`/`Roboto`).
- `hexToRgba(hex, alpha)` — derives translucent `rgba(...)` values (email `box-shadow`, offline-HTML
  hover tints, featured-card overlays) from a `BRAND_COLORS`/`BRAND_DARK_COLORS` hex without raw
  color literals.

Every non-CSS color consumer across both apps (`apps/web/src/templates/{contact-form,broadcast}.template.ts`,
`apps/admin/src/templates/{invite,password-reset}.template.ts`, `apps/admin/src/service/content/sermons/pdf-html.ts`,
`apps/admin/src/lib/pwa/offline-html.ts`, `apps/{web,admin}/src/app/manifest.ts`,
`apps/{web,admin}/src/app/[locale]/layout.tsx`, and `apps/web/src/utils/predica/featuredCard.ts` +
`.claude/scripts/predica/build-predica-featured.mjs`) derives exclusively from these exports.
`packages/ui/src/brand.test.ts` parses `:root` and `.dark` from `packages/ui/src/tokens.css`
directly and fails if any CSS-backed hex drifts or if any email/PDF/offline contrast pair falls
below WCAG AA.

`tokens.css` is **not** fully self-contained — two things it relies on from the outside, which every
consumer (including a future third app) must satisfy:

1. **Fonts.** `--font-sans` / `--font-serif` reference `--font-outfit` / `--font-playfair`, two CSS
   custom properties `tokens.css` never defines. They come from `next/font`, defined once in
   `@idcr/ui/fonts` (`Outfit` + `Playfair_Display`, exported as `fontVariables`) and applied to
   `<body>` in each app's root layout, `not-found` and `global-error` (ICR-248). Both `apps/web` and
   `apps/admin` do this today. A consumer that skips this falls back to the browser
   default font with no error.
2. **The community background image.** `--background-image-community` is a root-absolute URL
   (`url("/assets/img/community_redentor_camp.jpeg")`) that resolves against whichever app's
   `public/` serves the page. `apps/admin` has already copied the asset to
   `apps/admin/public/assets/img/community_redentor_camp.jpeg`. A consumer missing the file at that
   exact path gets a silent broken image, not a build error.

## 3. Derived tokens (shipped in `tokens.css` since ICR-240)

The design uses a handful of tokens beyond the shadcn base palette. ICR-240 added them to
`packages/ui/src/tokens.css` (`:root`, `.dark`, and a `--color-<name>` mapping in `@theme inline`, so
`text-gold`, `bg-status-active-bg` and so on are real utilities), with the values below unchanged.
`tasks/specs/design-system/styles.css` mirrors them, and `verify-artifacts.mjs`'s
`checkTokensCssParity` fails if the two files drift:

| Token                  | Light                   | Dark                  | Notes                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------- | ----------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--gold`               | `35 45% 46%`            | `35 40% 58%`          | Derived from the `--secondary` hue. Sparing use — leadership/favourite accents (e.g. the calendar's birthday `.star` marker). Light L darkened 62%->46% (PR #112 whole-palette contrast sweep): as a graphical fill it needs WCAG 1.4.11's 3:1, not 4.5:1, but the original was 2.293:1 on `--card` / 2.193:1 on `--background`. Verified: 3.636:1 / 3.476:1. Dark already passed (6.464:1 / 6.907:1), left unchanged. |
| `--status-active-fg`   | `160 60% 29%`           | `160 55% 60%`         | Status-dot text/icon colour, "Activo". Light L darkened 34%->29% for WCAG AA (Codex round-4 P2; 3.66:1 -> 4.77:1 on `--card`).                                                                                                                                                                                                                                                                                         |
| `--status-active-bg`   | `160 60% 34% / .12`     | `160 55% 50% / .15`   | Status-dot background, "Activo".                                                                                                                                                                                                                                                                                                                                                                                       |
| `--status-occ-fg`      | `35 70% 33%`            | `35 75% 62%`          | "Ocasional". Light L darkened 38%->33% for WCAG AA (Codex round-4 P2; 3.81:1 -> 4.80:1 on `--card`).                                                                                                                                                                                                                                                                                                                   |
| `--status-occ-bg`      | `35 70% 45% / .14`      | `35 70% 50% / .16`    | "Ocasional".                                                                                                                                                                                                                                                                                                                                                                                                           |
| `--status-inactive-fg` | `215.4 16.3% 42%`       | `215 20.2% 65.1%`     | "Inactivo". Replaces the old direct `--muted-foreground`-on-`--muted` reuse, which was an AA near-miss (4.34:1, PR #112 post-review vigil thread 3660378517) — see §3a. Light darkened 46.9%->42%L; dark unchanged (already passed). Verified (composited over `--card`): 4.894:1 / 5.501:1.                                                                                                                           |
| `--status-inactive-bg` | `215.4 16.3% 47% / .12` | `215 20.2% 50% / .15` | "Inactivo" — translucent wash over `--card`, mirroring Activo/Ocasional's pattern instead of the old opaque `--muted` swatch.                                                                                                                                                                                                                                                                                          |

## 3a. Contrast fixes to the production palette (PR #112 post-review vigil)

Findings from the same post-PR vigil that produced §3's status tokens (`tasks/specs/ICR-18-vigil-handoff.md`). Unlike §3's `--status-*` tokens, the destructive-palette fix below **widens ICR-18's D1 design-only scope** by explicit maintainer decision (2026-07-27) — it edits `packages/ui/src/tokens.css`, the shared production palette both apps consume, not just the design-system spec files.

**F1/F2 — destructive contrast (threads 3660378508, 3660378512).** `--destructive` was designed as a _background_ token (buttons, badge fills) and was unsafe both as a background at its old light lightness and as small foreground text at any lightness:

| Pair                                                        | Before                         | After                                                                                       |
| ----------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------- |
| Light button: `--destructive-foreground` on `--destructive` | 3.59:1 (fail)                  | `--destructive` darkened `60.2%L`->`46%L` (same hue/sat) -> **4.987:1**                     |
| Dark button: `--destructive-foreground` on `--destructive`  | 9.564:1 (already passes)       | unchanged, recorded only                                                                    |
| Light text: `--destructive` on `--card`                     | 3.76:1 (fail)                  | new `--destructive-text: 0 84.2% 40%` -> **6.526:1** on `--card`, 6.240:1 on `--background` |
| Dark text: `--destructive` on `--card`                      | 1.67-1.79:1 (fail, unreadable) | new `--destructive-text: 0 84.2% 68%` -> **5.576:1** on `--card`, 5.958:1 on `--background` |

**ICR-240: dark `--destructive-text` lifted `65%L` -> `68%L`.** ICR-240 moved every foreground
`text-destructive` in `apps/admin` (25 lines, including `hover:` / `focus:` variants) to
`text-destructive-text`. One of those is a ghost button (`hover:bg-accent`) whose hover text sits on
dark `--accent`: at `65%L` that pair was 4.429:1, below AA. At `68%L` it is **4.861:1**, and every other
pair improves (was 5.081:1 on `--card`, 5.429:1 on `--background`). The light value is unchanged and
already 5.960:1 on `--accent`. `apps/admin/src/design-tokens.test.ts` now fails on any unsafe
`text-destructive` in the admin source tree; `apps/web/src/design-tokens.test.ts` does the same for
the website.

`--destructive-text` is a dedicated pair for small FOREGROUND text (field errors, destructive menu items) — `--destructive` itself stays background-only. Added to `packages/ui/src/tokens.css` (both `@theme inline` as `--color-destructive-text` and the `:root`/`.dark` blocks) and mirrored verbatim in `tasks/specs/design-system/styles.css`. App-level rewires (genuine small-foreground-text usages of the old `text-destructive` utility, found by grepping both apps for `destructive` as a Tailwind text class — background usages on `Button`/`toast` were left alone):

- ~~`apps/web/src/components/ui/form.tsx`~~ — deleted as dead code in `ICR-37` (zero callers; `apps/web` forms use `@idcr/ui` primitives directly).
- `apps/admin/src/app/[locale]/(auth)/login/login-form.tsx` — the sign-in error banner.
- `apps/admin/src/components/shell/sign-out-button.tsx` — the inline sign-out error.

`packages/ui` versions via a Changesets patch (`.changeset/icr-18-destructive-contrast.md`), which cascades a patch to `@idcr/web` and `@idcr/admin` per `updateInternalDependencies: "patch"` (`docs/architecture/versioning.md`).

## 3b. Pager hit-target fix (PR #112 post-review vigil)

**F5 — pager hit-halo overlap (thread 3660378526).** `.pager button` was `min-width: 30px` with a `::before` halo (`inset: 0 -7px`, `36px` wide) inside a `.pager` with `gap: 6px` — pitch was only `30 + 6 = 36px`, so adjacent halos overlapped by `44 - 36 = 8px` and a click near a pager boundary could activate the neighbouring page. This was a regression from round 1's own width fix (widening `.pager button` without re-checking the halo it already had), not a v1 defect. Fixed the same way round 4 fixed seven other controls: floored `.pager button` to `min-width: 44px` directly and deleted its `::before` halo, so the pitch becomes `44 + 6 = 50px` — no overlap. Measured headlessly (`getBoundingClientRect`) across every artifact rendering a pager: adjacent buttons now sit `913-957`, `963-1007`, … (6px gaps, no intersection). The three remaining halo users were measured the same way everywhere they appear, via the gate's own rendered pass (§1): `.icon-btn` (`inset: 0 -4px`) and `.kebab` (`inset: 0 -7px`) across `people-list`, `person-detail`, `roles-matrix`, `users`, `calendar-month`, `Table`, `DropdownMenu` all render a clean 44x44 hit area with no overlap against neighbouring controls. `.th-sort` (`inset: -14px 0`, vertical-only, `Table.html`) is the delicate one — its halo's bottom edge sits 1.5px past the header row into the first body row's vertical range (measured: halo `[105.75, 151]` vs. first body row `[149.5, 218.5]`), but no interactive control occupies that overlapping strip in the current layout, so the gate's actual overlap check (element-vs-element, not row-vs-row) reports clean. Recorded rather than "fixed" because there's nothing to fix yet — re-run the gate if anything is ever added to that cell.

## 3c. Whole-palette contrast sweep (PR #112 post-review vigil)

Every fg/bg (or fill/stroke) token pair this stylesheet actually composites together, both themes,
computed the same way §3a/§3's pairs were (direct WCAG ratio, or alpha-compositing over the
declared base for a translucent pair) and now enforced by a static gate rule (`checkTokenContrast` in
`verify-artifacts.mjs` — see §1's header comment). Two more near-misses turned up beyond `--gold`
(§3's table) — both the same shape as the original `--status-inactive` defect (thread 3660378517):
raw `--muted-foreground` used directly as text against a muted-tinted background. Both were repointed
to the already-existing `--status-inactive-fg` token (background left untouched in each case) rather
than raising the base pair, which would have rippled into every other opaque-`--muted` consumer.

**Round 7 addendum (thread 3662285579):** the table above was hand-maintained, and so was the gate
rule's `CONTRAST_PAIRS` list — nothing mechanically confirmed it was _complete_. A companion function,
`checkContrastPairsCompleteness`, now scans every CSS block for a same-block `color`/`fill`/`stroke` +
`background`/`background-color` co-occurrence and fails if the pair has no `CONTRAST_PAIRS` entry. Five
such pairs turned up missing (the four new rows at the bottom of the table below; the fifth,
`status-inactive-fg` on opaque `muted` for `.badge.b-neutral`, was already in the table above as its
own row). None is a live failure, but two use a translucent `--primary` background that composites
over a specific container (`--sidebar` for `.nav-item.active`, `--card` for `.avatar`) — context a
CSS-text scan can't infer, which is why the curated list still carries the compositing base and the
scan only proves nothing is _missing_, not that a base is right.

| Pair                                                                                   | Light                        | Dark     | Status                                                                                    |
| -------------------------------------------------------------------------------------- | ---------------------------- | -------- | ----------------------------------------------------------------------------------------- |
| `foreground` on `background`                                                           | 17.113:1                     | 17.092:1 | pass                                                                                      |
| `card-foreground` on `card`                                                            | 17.899:1                     | 15.996:1 | pass                                                                                      |
| `popover-foreground` on `popover`                                                      | 17.899:1                     | 17.092:1 | pass                                                                                      |
| `primary-foreground` on `primary`                                                      | 6.502:1                      | 6.005:1  | pass (brand mark, `.seg button.on`, `.btn-primary`, pager `.on`)                          |
| `secondary-foreground` on `secondary`                                                  | 14.211:1                     | 13.945:1 | pass (`.tag`, `.btn-secondary`)                                                           |
| `muted-foreground` on `muted` (graphical, 3:1 — icon fill only, see below)             | 4.341:1                      | 5.696:1  | pass — `.avatar-photo`'s SVG fill/stroke is the only remaining opaque use                 |
| `accent-foreground` on `accent`                                                        | 16.296:1                     | 13.945:1 | pass                                                                                      |
| `destructive-foreground` on `destructive`                                              | 4.987:1 (fixed, was 3.59:1)  | 9.564:1  | pass — fixed in §3a (F1)                                                                  |
| `sidebar-foreground` on `sidebar`                                                      | 9.992:1                      | 16.125:1 | pass                                                                                      |
| `sidebar-primary-foreground` on `sidebar-primary`                                      | 16.960:1                     | 6.713:1  | pass                                                                                      |
| `sidebar-accent-foreground` on `sidebar-accent`                                        | 16.125:1                     | 13.548:1 | pass                                                                                      |
| `destructive-text` on `card`                                                           | 6.526:1                      | 5.576:1  | pass — new token, §3a (F2); dark lifted to 68%L by ICR-240                                |
| `destructive-text` on `background`                                                     | 6.240:1                      | 5.958:1  | pass — new token, §3a (F2); dark lifted to 68%L by ICR-240                                |
| `gold` on `card` (graphical, 3:1)                                                      | 3.636:1 (fixed, was 2.293:1) | 6.464:1  | pass — fixed above (§3)                                                                   |
| `gold` on `background` (graphical, 3:1)                                                | 3.476:1 (fixed, was 2.193:1) | 6.907:1  | pass — fixed above (§3)                                                                   |
| `status-active-fg` on `status-active-bg` (over `card`)                                 | 4.765:1                      | 6.785:1  | pass (Codex round-4 P2, pre-vigil)                                                        |
| `status-occ-fg` on `status-occ-bg` (over `card`)                                       | 4.800:1                      | 6.456:1  | pass (Codex round-4 P2, pre-vigil)                                                        |
| `status-inactive-fg` on `status-inactive-bg` (over `card`) — `.b-active`/`.b-inactive` | 4.894:1 (fixed, was 4.341:1) | 5.501:1  | pass — fixed in §3                                                                        |
| `muted-foreground` on `muted/.5` over `card` — `thead th`                              | 4.544:1                      | 6.122:1  | pass, thin margin light — recorded, not changed                                           |
| `status-inactive-fg` on opaque `muted` — `.badge.b-neutral`                            | 5.179:1 (fixed, was 4.341:1) | 5.696:1  | pass — **new fix, this sweep**                                                            |
| `status-inactive-fg` on `muted/.5` over `background` — `.cal-dow div`                  | 5.299:1 (fixed, was 4.441:1) | 6.361:1  | pass — **new fix, this sweep**                                                            |
| `foreground` on `card`                                                                 | 17.899:1                     | 15.996:1 | pass — trivial (`foreground` === `card-foreground` in this palette), round 7              |
| `foreground` on `accent` — `.kebab:hover`                                              | 16.347:1                     | 13.945:1 | pass, round 7                                                                             |
| `.nav-item.active`: `primary` on `primary`/0.1 light /0.18 dark, over `sidebar`        | 5.590:1                      | 4.573:1  | pass, thin margin dark — round 7, codex's flagged example, not a live failure             |
| `.avatar`: `primary` on `primary`/.12, over `card`                                     | 5.644:1                      | 4.714:1  | pass, thin margin dark — round 7; also verified over `sidebar` context: 5.416:1 / 5.056:1 |

**ICR-240 additions.** The pairs the admin app now renders with the §3d tokens, also in
`CONTRAST_PAIRS` and in `packages/ui/src/tokens.test.ts` (which computes them from `tokens.css`
itself):

| Pair                                                                                       | Light         | Dark          | Status                                          |
| ------------------------------------------------------------------------------------------ | ------------- | ------------- | ----------------------------------------------- |
| `info-fg` on `info-bg`, over `card` / `background`                                         | 7.121 / 6.826 | 6.469 / 6.963 | pass — `Notice` info, `StatusChip` changed      |
| `warning-fg` on `warning-bg`, over `card` / `background`                                   | 6.282 / 6.034 | 7.478 / 8.040 | pass — `Notice` warning, draft, `MissingEnChip` |
| `success-fg` on `success-bg`, over `card` / `background`                                   | 5.955 / 5.714 | 7.340 / 7.918 | pass — `Notice` success, published              |
| `review-fg` on `review-bg`, over `card` / `background`                                     | 7.420 / 7.110 | 6.184 / 6.632 | pass — `NeedsReviewChip`                        |
| `chart-1..5` on `card` / `background` (graphical, 3:1)                                     | see §3d       | see §3d       | pass, all ten pairs in both themes              |
| `Notice` error: `destructive-text` on `destructive`/.1 light, /.15 dark, over `background` | 5.278:1       | 5.736:1       | pass                                            |
| `Notice` error: same, over `card`                                                          | 5.511:1       | 5.411:1       | pass                                            |
| `ActionMenu` focus: `destructive-text` on `destructive`/.1, over `popover`                 | 5.511:1       | 5.822:1       | pass                                            |
| Ghost hover: `destructive-text` on `accent`                                                | 5.960:1       | 4.861:1       | pass — needed the 68%L lift (§3a)               |

**ICR-242 additions.** Verified pairs for the completed primitive catalog (`Badge`, `Avatar`, `Sidebar`), enforced by `packages/ui/src/tokens.test.ts` without modifying `tokens.css`:

| Pair                                                                                                            | Light              | Dark               | Status                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `Badge` gold: `status-occ-fg` on `gold`/0.12 (light) / `gold` on `gold`/0.15 (dark), over `card` / `background` | 4.88 / 4.68        | 5.07 / 5.47        | pass — light `--gold` is graphical-only (3.64:1 on `--card`), so light text pairs the same `35°` hue `--status-occ-fg` |
| `Avatar` fallback: `primary` on `primary`/0.12, over `card` / `background` / `sidebar`                          | 5.64 / 5.41 / 5.42 | 4.71 / 5.08 / 5.06 | pass                                                                                                                   |
| `Sidebar` tagline: `muted-foreground` on `sidebar`                                                              | 4.55:1             | 6.91:1             | pass — upgrades `apps/admin` sidebar tagline from `text-sidebar-foreground/70` (4.26:1 light)                          |

**ICR-243 additions.** Verified light-mode hex pairs for HTML emails (`broadcast`, `post-notification`,
`contact-form`, `invite`), sermon PDFs, and featured cards, enforced by `packages/ui/src/brand.test.ts`
directly against `BRAND_COLORS` without modifying `tokens.css`:

| Pair                                                        | Ratio                 | Status                                                                                             |
| ----------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| `primaryForeground` (`#F8FAFC`) on `primary` (`#0059B3`)    | 6.52:1                | pass — email header alt text & CTA buttons (`post-notification`, `invite`)                         |
| `primary` (`#0059B3`) on `card` (`#FFFFFF`)                 | 6.82:1                | pass — email body links & sermon PDF `h2` headings                                                 |
| `primary` (`#0059B3`) on `muted` (`#F1F5F9`)                | 6.22:1                | pass — broadcast email footer unsubscribe link                                                     |
| `foreground` (`#0F1729`) on `card` / `background` / `muted` | 17.87 / 17.10 / 16.32 | pass — email body copy, headings, outer canvas, and contact-form message box                       |
| `subtleForeground` (`#5A687D`) on `muted` (`#F1F5F9`)       | 5.17:1                | pass — email footers (`--status-inactive-fg` mirror; replaces AA-failing `mutedForeground` 4.34:1) |
| `subtleForeground` (`#5A687D`) on `card` (`#FFFFFF`)        | 5.66:1                | pass — contact-form field labels & invite expiry note (replaces legacy `#777` at 4.48:1)           |
| `mutedForeground` (`#64748B`) on `card` (`#FFFFFF`)         | 4.76:1                | pass — invite footer (replaces legacy `#999` at 2.85:1) & sermon PDF cover metadata / verse quotes |
| `gold` (`#AA7E41`) on `card` (graphical, 3:1)               | 3.64:1                | pass — graphical accent (WCAG 1.4.11)                                                              |

Status-chip dots use the fg token, so their 3:1 is covered by the fg-on-bg rows. Feedback borders are
decorative (the wash, icon and text identify a `Notice` or chip), so WCAG 1.4.11 does not gate them.

## 3d. Semantic feedback tokens and chart palette (ICR-240)

**Feedback tokens.** Four variants — `info`, `warning`, `success`, `review` — each with `-fg` (text),
`-bg` and `-border` (translucent washes, the same pattern as `--status-*-bg`). They switch with
`.dark` on their own, so a consumer writes `border-info-border bg-info-bg text-info-fg` with no
`dark:` classes. Every fg-on-bg pair clears 4.5:1 over both `--card` and `--background`, in both
themes (ratios in §3c). Consumers today: `apps/admin`'s `Notice` (info/warning/success),
`StatusChip` (draft = warning, changed = info, published = success), `NeedsReviewChip` (review) and
`MissingEnChip` (warning).

| Token              | Light                | Dark                 |
| ------------------ | -------------------- | -------------------- |
| `--info-fg`        | `214 80% 34%`        | `214 90% 74%`        |
| `--info-bg`        | `214 90% 50% / 0.1`  | `214 90% 55% / 0.16` |
| `--info-border`    | `214 90% 50% / 0.35` | `214 90% 60% / 0.4`  |
| `--warning-fg`     | `32 85% 28%`         | `38 90% 66%`         |
| `--warning-bg`     | `38 92% 50% / 0.14`  | `38 92% 50% / 0.16`  |
| `--warning-border` | `38 92% 45% / 0.45`  | `38 92% 55% / 0.4`   |
| `--success-fg`     | `160 70% 24%`        | `160 60% 62%`        |
| `--success-bg`     | `160 60% 40% / 0.12` | `160 60% 45% / 0.16` |
| `--success-border` | `160 60% 36% / 0.4`  | `160 60% 50% / 0.4`  |
| `--review-fg`      | `270 55% 40%`        | `270 80% 78%`        |
| `--review-bg`      | `270 70% 55% / 0.1`  | `270 70% 60% / 0.18` |
| `--review-border`  | `270 60% 50% / 0.35` | `270 70% 65% / 0.4`  |

The `Notice` **error** variant does not use these: it keeps the `--destructive` wash
(`bg-destructive/10`, `dark:bg-destructive/15`) under `text-destructive-text` (§3a).

**Chart palette.** `.dark` now overrides `--chart-1..5` (before ICR-240 it had none, so dark charts
rendered the light hues on navy). The dark hues follow the shadcn dark chart set, with chart-1 lifted
to 55%L. Light chart-1/-4/-5 were darkened, lightness only, because they were below 3:1 on
`--background` (2.97, 1.60 and 1.95:1). No app uses `chart-*` yet, so no rendered pixel changed.
Every series is a graphical object and clears 3:1 (WCAG 1.4.11) on `--card` and `--background`:

| Token       | Light                   | Light card / bg | Dark          | Dark card / bg |
| ----------- | ----------------------- | --------------- | ------------- | -------------- |
| `--chart-1` | `12 76% 56%` (was 61%L) | 3.572 / 3.415   | `220 70% 55%` | 3.681 / 3.933  |
| `--chart-2` | `173 58% 39%`           | 3.318 / 3.172   | `160 60% 45%` | 6.624 / 7.078  |
| `--chart-3` | `197 37% 24%`           | 9.935 / 9.499   | `30 80% 55%`  | 6.575 / 7.025  |
| `--chart-4` | `43 74% 40%` (was 66%L) | 3.309 / 3.164   | `280 65% 60%` | 4.152 / 4.436  |
| `--chart-5` | `27 87% 46%` (was 67%L) | 3.422 / 3.272   | `340 75% 55%` | 3.994 / 4.268  |

## 4. Architecture & "design system first" rule

**The boundary: primitives are shared; feature/domain components stay app-local.**

```
                packages/ui  (@idcr/ui)
                ┌──────────────────────────────────────────┐
                │  tokens.css, base.css  ← CSS tokens/base │
                │  @idcr/ui/fonts        ← Outfit/Playfair │
                │  @idcr/ui/theme        ← ThemeProvider & │
                │                          ThemeToggle     │
                │  cn(), LOGO,           ← shared helpers  │
                │  BRAND_COLORS,           & brand tokens  │
                │  BRAND_DARK_COLORS,      (ICR-243/244)   │
                │  BRAND_FONTS, hexToRgba                  │
                │  ELEVATIONS, Z_LAYERS, MOTION_DURATIONS  │
                │  30 shared primitives (Button, Input,    │
                │  Textarea, Label, Checkbox, Select,      │
                │  Field, Dialog, ConfirmDialog,           │
                │  DropdownMenu, ActionMenu, Card, Table,  │
                │  Notice, Badge, Avatar, Tabs,            │
                │  Pagination, SegmentedToggle, Sidebar,   │
                │  Typography, Toast/Toaster, Spinner,     │
                │  Container, Divider, SectionHeader,      │
                │  PageHeader, EmptyState, Skeleton,       │
                │  Tooltip)                                │
                └──────────────────────────────────────────┘
                     ▲                             ▲
   import { Button } │                             │ import { Button }
                     │                             │
              ┌──────┴───────┐             ┌───────┴──────┐
              │   apps/web   │             │  apps/admin  │
              │              │             │              │
              │ feature cpts │             │ feature cpts │
              │ stay local:  │             │ stay local:  │
              │ SermonCard,  │             │ PeopleTable, │
              │ BlogPostCard,│             │ CalendarGrid,│
              │ ContactForm, │             │ RolesMatrix, │
              │ CreedSection │             │ AppShell     │
              └──────────────┘             └──────────────┘
```

**Design system first (binding rule for every PR and spec).**

1. **Use `@idcr/ui` primitives and semantic tokens first.** Never build a local duplicate of an
   `@idcr/ui` primitive under `apps/*/src/components/`.
2. **Add missing reusable primitives to `packages/ui`.** When a feature needs a new reusable
   primitive, add it to `packages/ui` (folder+barrel layout, RSC-safe when stateless, pointer-aware
   hit targets, zero `next-intl` imports — callers pass localized strings), with a **Changeset** and
   a **`/design-system` catalog section** (§10).
3. **App-local components are domain or feature compositions only.** `SermonCard`, `BlogPostCard`,
   `ContactForm`, `CreedSection`, `AppShell`, and feature tables stay local because they couple to
   app-specific data models or `next-intl` namespaces. The only permitted app-local folders under
   `apps/web/src/components/ui/` are `icon-card/` (wraps web-only Framer Motion) and `motion/`;
   `apps/admin/src/components/ui/` does not exist, and `apps/admin/src/components/shell/sidebar.tsx:Sidebar`
   is the sole documented feature-shell wrapper composing `@idcr/ui`'s `Sidebar` with `NAV_ITEMS`,
   permissions, and `next-intl`.
4. **Non-CSS surfaces derive from `@idcr/ui` brand exports.** Emails, PDFs, PWA manifests,
   `viewport.themeColor`, offline HTML, and featured cards use `BRAND_COLORS`, `BRAND_DARK_COLORS`,
   `BRAND_FONTS`, and `hexToRgba` — never raw hex, `rgb()`, or `hsl()` literals.

**Shipped state (updated after ICR-244):** `packages/ui` ships **30 shared primitives** in
folder+barrel layout alongside `cn()`, `LOGO`, `BRAND_COLORS`, `BRAND_DARK_COLORS`,
`BRAND_COLOR_CSS_VARS`, `BRAND_FONTS`, `hexToRgba`, `ELEVATIONS`, `Z_LAYERS`, `MOTION_DURATIONS`,
`tokens.css`, `base.css`, `@idcr/ui/fonts`, and `@idcr/ui/theme`. The root barrel
(`packages/ui/src/index.ts`) carries no `"use client"` directive so Server Components can import
stateless primitives (`Badge`, `Pagination`, structural `Sidebar` containers, `Typography`,
`Divider`, `Container`, `SectionHeader`, `Spinner`, `PageHeader`, `EmptyState`, `Skeleton`, `Card`,
`Table`, `Notice`, `Field`, `Button`, `Input`, `Textarea`) and brand tokens directly; only
interactive Radix modules (`Label`, `Checkbox`, `Select`, `Dialog`, `ConfirmDialog`,
`DropdownMenu`, `ActionMenu`, `Avatar`, `Tabs`, `SegmentedToggle`, `SidebarTooltip`, `Tooltip`, and
the toast modules `Toast`, `Toaster`, `use-toast`) carry `"use client"`. Both `apps/web` and
`apps/admin` run system dark mode (`@idcr/ui/theme` `ThemeProvider` + `ThemeToggle` with `ghost`,
`outline`, and `menu` variants, callers passing translated labels), `apps/web` switches navbar
logos by theme, and the toast store (`useToast`/`toast`) is a single module-level singleton in
`@idcr/ui`.

**Admin shared UI (ICR-250).** Every admin page title is a `PageHeader` (a `div`, never a second
`banner`), so `apps/admin/src` holds no literal `<h1`; empty lists use `EmptyState`; route
`loading.tsx` files compose `Skeleton` through `components/shell/page-skeletons.tsx` (none for
sign-in, no-access and not-found); icon-only buttons get a `Tooltip` while keeping their
`aria-label`, because touch never opens a tooltip. `apps/admin` mounts the one `Toaster` in
`app/[locale]/layout.tsx`, with `closeLabel` and `label` from the `common` messages.

**Toast versus inline (admin rule).** Confirmations and failures after a save, delete, invite, role
or status change are toasts (default for success, destructive for failure), raised through
`components/feedback/use-toasting-action.ts` for server-action forms or a direct `toast()`. The
toast is raised from the wrapped action itself, not an effect, so it still fires when the row
unmounts as the page refreshes. Anything the user fixes before resubmitting stays inline: field
errors, `ErrorSummary`, the sign-in error, the media name and alt checks, an `invalid` refusal in
the create-role and invite forms, and the publish "site not refreshed yet" warning with its Retry
button (it carries an action). A store of one (`TOAST_LIMIT = 1`) means a second toast replaces the
first.

**Colour rule and the `ds-allow:` inline marker convention (ICR-244).** Across `packages/ui/src`,
`apps/web/src`, `apps/web/lib`, and `apps/admin/src`, all styling uses semantic tokens only. Static
guardrails in `design-tokens.test.ts` (§11) fail on:

- Any raw Tailwind palette step (`text-blue-600`, `bg-gray-100`, etc.) — **zero exceptions**.
- Any arbitrary font size (`text-[13px]`, `[font-size:…]`) — **zero exceptions**.
- Any bare `white`/`black` utility (`text-white`, `bg-black/60`, etc.) unless the same line or
  immediately preceding line carries `ds-allow: media-overlay — <reason>` (used for translucent
  dialog scrims and dark-photography hero/caption/navbar overlays).
- Any arbitrary color utility (`bg-[#…]`, `[text-shadow:…rgb(…)]`) or non-CSS color literal
  (`#RGB`/`#RRGGBB`/`rgb(`/`rgba(`/`hsl(`/`hsla(` outside `packages/ui/src/brand.ts`) unless the
  same line or immediately preceding line carries `ds-allow: media-overlay — <reason>` or
  `ds-allow: brand-mark — <reason>` (used for the official four-color Google "G" SVG mark on the
  admin sign-in screen, §8).

The guardrails also ban `text-destructive` as foreground text (use `text-destructive-text`) and
hand-rolled `Loader2` spinners in `apps/admin` (use `Spinner`).

## 4a. Type scale

`Typography` is the single source of text styles (ICR-247). Every size is a Tailwind step or a named
`--text-*` token; **no arbitrary font sizes** (`text-[11px]`, `text-[length:…]`, `[font-size:…]`) in
`apps/*/src` or `packages/ui/src` (enforced by `design-tokens.test.ts` in all three). Use a scale
step, or add one here and in `tokens.css`.

| Variant      | Default element | Classes                                                                         | Size (mobile / `md`+)   |
| ------------ | --------------- | ------------------------------------------------------------------------------- | ----------------------- |
| `display`    | `h1`            | `font-serif text-5xl md:text-6xl font-bold leading-tight text-foreground`       | 48px / 60px             |
| `h1`         | `h1`            | `font-serif text-4xl font-bold text-foreground`                                 | 36px                    |
| `h2`         | `h2`            | `font-serif text-3xl font-bold text-foreground`                                 | 30px                    |
| `h3`         | `h3`            | `font-serif text-xl md:text-2xl font-bold text-foreground`                      | 20px / 24px             |
| `h4`         | `h4`            | `font-sans text-lg font-bold text-foreground`                                   | 18px                    |
| `h5`         | `h5`            | `font-sans text-base font-bold text-foreground`                                 | 16px                    |
| `h6`         | `h6`            | `font-sans text-base font-semibold text-foreground`                             | 16px                    |
| `body`       | `p`             | `font-sans text-lg leading-7 sm:text-xl sm:leading-8 text-foreground`           | 18px / 20px (from `sm`) |
| `body1`      | `p`             | `font-sans text-base text-foreground`                                           | 16px                    |
| `body2`      | `p`             | `font-sans text-sm text-foreground`                                             | 14px                    |
| `caption`    | `span`          | `font-sans text-xs text-muted-foreground`                                       | 12px                    |
| `small`      | `span`          | `font-sans text-2xs text-muted-foreground`                                      | 11px (the `2xs` step)   |
| `overline`   | `span`          | `font-sans text-xs uppercase text-muted-foreground`                             | 12px                    |
| `blockquote` | `blockquote`    | `font-sans text-lg md:text-xl italic py-4 px-6 border-l-4 … text-foreground/90` | 18px / 20px             |

The element is chosen by the caller (`component` prop); the "default element" column is the usual
pairing, not enforced. `display` copies the home-hero heading; `small` and `display` have no call
site yet. `text-2xs` is `0.6875rem` (11px) with no line-height token, so line height stays inherited
exactly as the arbitrary `text-[11px]` classes it replaced (§8).

## 4b. Elevation, layers and motion (ICR-249)

Shadows, stacking order and animation speeds are named tokens in `packages/ui/src/tokens.css`.
**No `z-[…]`, numeric `z-N`, `shadow-sm|md|lg|xl`, raw `duration-N`, `ease-[…]` or `tw-animate-css`
class** in `apps/*/src` or `packages/ui/src` (enforced by `design-tokens.test.ts` in all three).

**Elevation.** Literals in `@theme inline` (not `:root` variables, so Tailwind still parses their
colours exactly as it did for `shadow-sm`). Same values in dark mode.

| Utility          | Value (was)          | Use                                          |
| ---------------- | -------------------- | -------------------------------------------- |
| `shadow-card`    | Tailwind `shadow-sm` | Cards, inputs, buttons, sticky banners       |
| `shadow-raised`  | Tailwind `shadow-md` | Hover lift, popovers, tooltips               |
| `shadow-overlay` | Tailwind `shadow-lg` | Dialogs, toasts, menus, error and 404 panels |

Text shadows and the `box-shadow:` inside email and image HTML templates are not Tailwind utilities
and stay as written (emails cannot read CSS variables).

**Layers** (`:root --z-*`, one `@utility z-<name>` each; `Z_LAYERS` in `layers.ts` mirrors them),
bottom to top:

| Layer        | Value | What sits on it                                                    |
| ------------ | ----- | ------------------------------------------------------------------ |
| `z-base`     | 0     | Decorative backgrounds behind content                              |
| `z-raised`   | 10    | Lift inside one component (hero copy, sticky table cells, toolbar) |
| `z-sticky`   | 20    | Page-level sticky header (admin entry editor)                      |
| `z-fixed`    | 40    | Fixed chrome: website navbar, admin mobile nav, consent banner     |
| `z-overlay`  | 50    | Dialog backdrop                                                    |
| `z-modal`    | 50    | Dialog panel                                                       |
| `z-dropdown` | 60    | Select, dropdown menu, tooltip: above an open dialog               |
| `z-banner`   | 70    | Website draft-preview banner                                       |
| `z-toast`    | 100   | Toasts, above everything                                           |

`overlay` and `modal` share 50 on purpose: a nested dialog's backdrop must cover the dialog under
it, which DOM order decides when the values are equal. Radix popper wrappers copy the content's
computed `z-index`, so `z-dropdown` on the content reaches the portal wrapper.

**Motion.** `:root --duration-fast|normal|slow|slower|slowest` (150, 300, 400, 500, 700 ms: every
duration the apps used) and `--ease-standard` / `--ease-gentle`. `--default-transition-duration`
and `--default-transition-timing-function` point at `fast` and `standard`, so a bare `transition-*`
class takes the tokens. Other speeds use `duration-(--duration-normal)` (Tailwind has no theme
namespace for durations). `MOTION_DURATIONS` (seconds) feeds Framer Motion.

**Reduce motion.** `base.css` carries a `prefers-reduced-motion: reduce` block inside `@layer base`:
animation and transition durations 0.01 ms, delays 0, one iteration, `scroll-behavior: auto`, all
`!important` (an earlier layer's `!important` beats every utility). `.animate-spin` is exempt:
loading indicators keep turning (essential motion). Hover lifts and zooms become instant, not
removed.

**Website entrances.** Framer Motion's `reducedMotion="user"` (in `MotionScope`) disables transform
animations but keeps opacity fades, so entrances go through `entranceProps()` / `entranceVariants()`
in `apps/web/src/components/ui/motion/entrance.ts`. Under reduced motion they render the final state
as soon as the page hydrates (no `whileInView`, instant transition); `initial` is the same in both
branches so server and client HTML match. Components never write `initial={{ opacity: 0 …}}` or
`whileInView` themselves (tested). The admin has no Framer Motion; its one smooth scroll
(`error-summary.tsx`) checks the media query.

**`cn()` is extended.** tailwind-merge reads an unknown `shadow-card` as a shadow colour and does
not know `z-modal` is a z-index, so `cn("shadow-card", "shadow-black/20")` would drop one and
`cn("z-50", "z-modal")` would keep both. `cn.ts` uses `extendTailwindMerge` with `ELEVATIONS` and
`Z_LAYERS`; `cn.test.ts` pins it.

**Adding a level or layer.** Add the token to `tokens.css` (`@theme inline` shadow, or `:root`
value plus its `@utility`), the name to `layers.ts`, mirror `:root` values into
`tasks/specs/design-system/styles.css` and its Foundations swatches, and this section.

## 5. Shipped primitive catalog (30 primitives in `@idcr/ui`)

Every shared primitive lives in folder+barrel layout (`packages/ui/src/components/<name>/<Name>.tsx`
and `index.ts`), per `code-patterns-and-conventions.md`'s folder-per-thing convention.

| Primitive       | Path (`packages/ui/src/components/`)   | Shipped | Radix dep / Notes                                                |
| --------------- | -------------------------------------- | ------- | ---------------------------------------------------------------- |
| ActionMenu      | `action-menu/ActionMenu.tsx`           | ICR-241 | Composes `DropdownMenu` (CMS/admin contextual actions)           |
| Avatar          | `avatar/Avatar.tsx`                    | ICR-242 | `@radix-ui/react-avatar`                                         |
| Badge           | `badge/Badge.tsx`                      | ICR-242 | RSC-safe; 10 semantic variants + optional dot                    |
| Button          | `button/Button.tsx`                    | ICR-241 | `@radix-ui/react-slot` (`asChild`), CVA variants                 |
| Card            | `card/Card.tsx`                        | ICR-241 | RSC-safe; `CardHeader`/`Title`/`Description`/`Content`/`Footer`  |
| Checkbox        | `checkbox/Checkbox.tsx`                | ICR-241 | `@radix-ui/react-checkbox` (pointer-aware hit target)            |
| ConfirmDialog   | `confirm-dialog/ConfirmDialog.tsx`     | ICR-241 | Composes `Dialog` (CMS/admin destructive & confirm flows)        |
| Container       | `container/Container.tsx`              | ICR-247 | RSC-safe; `interface ContainerProps`, `cn()`                     |
| Dialog          | `dialog/Dialog.tsx`                    | ICR-241 | `@radix-ui/react-dialog` (`closeLabel` required, no `next-intl`) |
| Divider         | `divider/Divider.tsx`                  | ICR-247 | RSC-safe; semantic `border-border`, vertical `w-px`              |
| DropdownMenu    | `dropdown-menu/DropdownMenu.tsx`       | ICR-241 | `@radix-ui/react-dropdown-menu`                                  |
| EmptyState      | `empty-state/EmptyState.tsx`           | ICR-250 | RSC-safe                                                         |
| Field           | `field/Field.tsx`                      | ICR-241 | Shared form-field wrapper (label + error + description)          |
| Input           | `input/Input.tsx`                      | ICR-241 | Semantic tokens + pointer-aware hit target                       |
| Label           | `label/Label.tsx`                      | ICR-241 | `@radix-ui/react-label`                                          |
| Notice          | `notice/Notice.tsx`                    | ICR-241 | RSC-safe; `info`/`warning`/`success`/`error` semantic tokens     |
| PageHeader      | `page-header/PageHeader.tsx`           | ICR-250 | RSC-safe; `div` wrapper (never a second `banner`), `h3` title    |
| Pagination      | `pagination/Pagination.tsx`            | ICR-242 | RSC-safe; composed from `Button`, caller-provided `labels`       |
| SectionHeader   | `section-header/SectionHeader.tsx`     | ICR-247 | RSC-safe; delegates heading to `Typography` (`headingAs`)        |
| SegmentedToggle | `segmented-toggle/SegmentedToggle.tsx` | ICR-242 | `@radix-ui/react-toggle-group`                                   |
| Select          | `select/Select.tsx`                    | ICR-241 | `@radix-ui/react-select` (replaced legacy Headless UI Dropdown)  |
| Sidebar         | `sidebar/Sidebar.tsx`                  | ICR-242 | RSC layout containers + `@radix-ui/react-tooltip` rail           |
| Skeleton        | `skeleton/Skeleton.tsx`                | ICR-250 | RSC-safe                                                         |
| Spinner         | `spinner/Spinner.tsx`                  | ICR-247 | RSC-safe; required `label`, exempt from reduce-motion freeze     |
| Table           | `table/Table.tsx`                      | ICR-241 | RSC-safe semantic HTML table                                     |
| Tabs            | `tabs/Tabs.tsx`                        | ICR-242 | `@radix-ui/react-tabs`                                           |
| Textarea        | `textarea/Textarea.tsx`                | ICR-241 | Semantic tokens                                                  |
| Toast / Toaster | `toast/Toast.tsx` + `Toaster.tsx`      | ICR-247 | `@radix-ui/react-toast`, `"use client"` singleton `useToast`     |
| Tooltip         | `tooltip/Tooltip.tsx`                  | ICR-250 | `@radix-ui/react-tooltip` (focus-scroll guarded, ICR-259)        |
| Typography      | `typography/Typography.tsx`            | ICR-247 | RSC-safe; single type scale (§4a)                                |

Additional subpath modules in `@idcr/ui`: `@idcr/ui/fonts` (`outfit`, `playfairDisplay`,
`fontVariables`), `@idcr/ui/theme` (`ThemeProvider`, `ThemeToggle`), `@idcr/ui/tokens.css`, and
`@idcr/ui/base.css`.

**Retired local UI history.** `apps/admin/src/components/ui/` was deleted completely in ICR-241.
In `apps/web/src/components/ui/`, legacy `form.tsx`, `content/`, and Headless-UI `dropdown/`
(single caller `formFields.tsx`, migrated to `@idcr/ui` `Select`) were deleted in ICR-37, and
`typography/`, `toast/`, `toaster/`, `loading-spinner/`, `container/`, `divider/`, and
`section-header/` moved to `@idcr/ui` in ICR-247. Only `icon-card/` and `motion/` remain local to
`apps/web` (enforced dynamically by `apps/web/src/design-tokens.test.ts`, §11).

## 6. Package wiring & Tailwind scanner rules

- **The `@source` and `@source not` directives in both apps (ICR-240, ICR-244).** Both
  `apps/web/src/app/globals.css` and `apps/admin/src/app/globals.css` carry:

  ```css
  @source "../../../../packages/ui";
  @source not "../../../../packages/ui/**/*.{test,spec}.{ts,tsx,js,jsx,mjs,cjs}";
  @source not "../../../../packages/ui/**/__tests__";
  @source not "../../../../packages/ui/src/test-utils";
  ```

  Tailwind resolves `@source` relative to the CSS file that declares it. Both `globals.css` files
  sit at `apps/<app>/src/app/`, so reaching repo-root `packages/ui` takes **four** `../` levels
  (`app` → `src` → `web`/`admin` → `apps` → repo root). Without `@source`, Tailwind v4's automatic
  scanner never walks into `packages/ui`, so any utility class referenced only there renders
  unstyled with no error or warning. Without the three `@source not` lines, Tailwind also scans
  `packages/ui`'s unit tests (such as `cn.test.ts`, `.test.js`/`.spec.mjs`, `__tests__/`, or
  `test-utils/`), leaking test-only utilities like `.z-50` and `.shadow-black/20` into both apps'
  production CSS bundles. Both apps' `design-tokens.test.ts` and post-build
  `scripts/verify-built-css.mjs` enforce these lines (§11; `monorepo-packages.md` §8).

- **`transpilePackages` and tree-shaking.** Both `apps/web/next.config.ts` and
  `apps/admin/next.config.ts` set `transpilePackages: ["@idcr/content", "@idcr/ui"]` and
  `experimental: { optimizePackageImports: ["@idcr/ui"] }`, paired with
  `"sideEffects": ["./src/tokens.css"]` in `packages/ui/package.json`.

- **Do not introduce a Tailwind JS preset.** Tailwind v4 in this repo is CSS-first — the shared
  "preset" _is_ `tokens.css`, consumed via `@import`. A `tailwind.config.ts` with no `@config`
  directive is dead code (`monorepo-packages.md` §4).

- **Radix packages & `peerDependencies` owned by `packages/ui` (ICR-241, ICR-242, ICR-37, ICR-247).**
  `packages/ui/package.json` declares `peerDependencies` (`react`, `react-dom`, `next`,
  `next-themes`) and owns all shared primitive dependencies (`@radix-ui/react-avatar`,
  `@radix-ui/react-checkbox`, `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`,
  `@radix-ui/react-label`, `@radix-ui/react-select`, `@radix-ui/react-slot`,
  `@radix-ui/react-tabs`, `@radix-ui/react-toast`, `@radix-ui/react-toggle-group`,
  `@radix-ui/react-tooltip`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`).
  `@idcr/ui` is the only package that declares `@radix-ui/react-toast`, `clsx`, and
  `tailwind-merge`.
- **Every Radix overlay resolves to one `@radix-ui/react-dismissable-layer` and one
  `@radix-ui/react-focus-scope` (ICR-256).** Each installed copy of those packages keeps its own
  module-level stack of open layers (which one answers Escape and outside clicks, who restores
  `body { pointer-events }`, which focus trap is active). With two copies, a Select or menu opened
  inside a Dialog is on top in its own stack and the Dialog is on top in its own, so one Escape closes
  both and the body keeps `pointer-events: none`. Dialog, DropdownMenu (through `react-menu`), Select,
  Tooltip and Toast must therefore pin the same copy. To upgrade, bump those overlays together in
  `packages/ui/package.json`, check `pnpm view <package>@<version> dependencies` for each, and run
  `pnpm install`; a `pnpm.overrides` entry is the fallback if a second copy survives.
  `packages/ui/src/radix-layers.lockfile.test.ts` reads `pnpm-lock.yaml` and fails, naming the
  package and version, when a second copy appears or an overlay resolves to another one.
  `nested-overlays.radix.test.tsx` proves the behaviour with real Radix.

## 7. Resolved defects (historical log)

Fixed by ICR-240: the five dead Tailwind v3 type tokens (now `--tracking-snug`, `--text-2xs`,
`--text-3xl`, `--text-4xl`, `--leading-tighter`; see §8 for the type-size deviation) and the
missing `.dark` chart overrides (§3d). (**Lesson recorded:** before claiming a token has zero
consumers, grep for the Tailwind utility such as `text-3xl`, not only the CSS variable.)

Fixed by ICR-241: the flat-file `apps/admin/src/components/ui/{button,input}.tsx` convention defect
(`apps/admin/src/components/ui/` was deleted in full and replaced by folder+barrel primitives in
`@idcr/ui`).

Fixed by ICR-37: the `Divider` vertical-variant collapse defect (`Divider` renders
`border-0 border-l border-border w-px min-h-4 self-stretch` with `aria-orientation="vertical"` and
semantic `border-border` on both orientations).

Fixed by ICR-244: the `packages/ui` test-class leak into both apps' compiled CSS (`.z-50` and
`.shadow-black/20` excluded via `@source not`, §6/§11), remaining hard-coded non-CSS color literals
in templates/PDFs/manifests/offline-HTML, and the missing official Google "G" mark on the admin
sign-in screen (§8).

_No open defects remain in this section._

## 8. Deviations from the v1 design prompt

The original mockup (`tasks/specs/design-mockups/people-list.html`, informally "v1") got several
things wrong that this system deliberately corrects. Recorded here so the deviation is a documented
decision, not a silent drift:

- **Hit targets (pointer-aware ruling locked in ICR-241).** v1 shipped 30–38px interactive controls
  against its own stated ≥44px bar, and the static HTML artifacts forced 44px even on desktop
  mouse layouts. Per the owner's standing ruling for `P-ICR-6` (2026-12-09), `@idcr/ui` implements
  **pointer-aware hit targets**: **`>=44×44px` with zero overlap on touch/mobile** (`pointer: coarse`
  or `< md`, via Tailwind v4 `max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11`,
  and `size-8 max-md:size-11 pointer-coarse:size-11` on `Checkbox` and `DialogContent` close
  buttons) and a **`>=32px` floor (`36px` default)** on desktop (`pointer: fine` and `>= md`).
  Because `min-height`/`min-width` expand the actual layout box rather than negative-inset
  `::before` halos, flex/grid gaps separate adjacent controls with zero overlap, caller height
  overrides (`h-12`, `h-14`) are never shrunk, and coarse-pointer tablets (`>= md`) retain the 44px
  touch floor. Sub-32px overrides (`h-6`/`h-7`/`size-7`) in `apps/admin` callers were retired in
  ICR-241.
- **Sample-data realism.** v1's sidebar/table sub-line reads "128 personas · 34 familias", which
  contradicts the documented reality of a **~40–60-person congregation**. This system's artifacts use
  **52 personas · 21 familias · 6 países de origen** throughout, and the pagination primitive shows the
  correspondingly correct **7 pages** (`ceil(52 / 8)`), not v1's 16.
- **Google "G" brand mark on the admin sign-in button (shipped in ICR-244).** The static
  `sign-in.html` artifact omitted the Google icon to stay purely token-driven, and ICR-127 initially
  shipped `apps/admin/src/app/[locale]/(auth)/login/login-form.tsx` as a text-only outline button.
  ICR-244 added the official decorative (`aria-hidden="true"`, `focusable="false"`) four-color
  Google "G" inline SVG (`#4285F4`, `#34A853`, `#FBBC05`, `#EA4335`) inside the outline
  `Continuar con Google` button, annotated with `ds-allow: brand-mark — official Google "G" mark`
  so the cross-tree color-literal guardrail (§11) permits the four fixed brand hexes while keeping
  the button clean in both light and dark modes.
- **Type scale: `--text-3xl` / `--text-4xl` keep the Tailwind defaults (ICR-240).**
  `foundations.html` labels h1 as `--text-4xl` at `2.5rem` and h2 as `--text-3xl` at `1.75rem`. The
  shipped tokens are `2.25rem` and `1.875rem`, Tailwind v4's defaults, so no heading on either app
  changed size when the dead v3 names were renamed (§7). Decided by the product ruling of
  2026-12-09 on ICR-240 ("dead v3 type tokens keep Tailwind default sizes"), because ICR-240 requires
  no visual change on the public site. Moving to the design values is a deliberate visual change to
  about 12 headings (36px → 40px for `text-4xl`, 30px → 28px for `text-3xl`) and belongs in its own
  ticket. `--tracking-snug` (`-0.011em`) and `--leading-tighter` (`1.1`) ship at their design values:
  nothing used them, so they change no pixel.
- **Type scale: `--text-2xs` is 11px, not the design's 10px (ICR-247).** The design value is
  `0.625rem` (10px). Nine call sites used an arbitrary `text-[11px]` and the admin media-picker
  badge used `text-[10px]`; the owner's answer of 2026-12-11 folded them all into one named step at
  `0.6875rem` (11px), so the nine sites keep their pixels and the badge grows by 1px (accepted).
  No `--text-2xs--line-height` is declared: `text-[11px]` set none, so line height stays inherited.
- **Admin page titles and pagers (ICR-250).** Every admin page title now renders at the `h3`
  variant (serif bold, 20px mobile and 24px desktop), not the artifact's 30px `.page-head h1`
  (ticket scope excludes redesigning layouts). The dashboard title drops from 30px to 24px and the
  404 title from 36px to 24px; the 403 and sign-in titles gain bold. The three hand-rolled
  previous/next pagers (content lists, authors, media library) become the shared `Pagination`, so
  they gain numbered pages; `Pagination` takes a `linkComponent` so paging stays a client
  navigation with the locale prefix.
- **Elevation, layers and motion (ICR-249).** The website mobile menu's shadow goes from
  `shadow-xl` to `shadow-overlay` (`lg`; owner-accepted). The navbar and consent banner move from
  `z-50` to `z-fixed` (40): nothing sat between 40 and 50, so no visible order changes. Popovers
  (select, dropdown menu, tooltip) sit above dialogs by value (`z-dropdown`, 60) instead of by DOM
  order at an equal `z-50`. The `animate-in`, `slide-in-*`, `fade-in` classes (from `tw-animate-css`,
  which is not installed) emitted no CSS and were removed; nothing a visitor saw changes.

## 9. i18n

`apps/web` stores UI messages at `apps/web/public/locales/{es-AR,en-US}.json`; `apps/admin` keeps
its own `next-intl` messages at `apps/admin/messages/{es-AR,en-US}.json` using **flat, unprefixed
top-level namespaces** (`nav`, `pages`, `auth`, `users`, `roles`, `content`, `common`, etc.) with no
`admin.` prefix anywhere. `@idcr/ui` never imports `next-intl` (enforced across the entire
`packages/ui/src` tree by `packages/ui/src/design-tokens.test.ts`, §11) — callers always pass
localized strings as props.

## 10. Live catalog and visual tests (ICR-251)

`apps/web` serves a catalog of every `@idcr/ui` export at **`/design-system`**: each primitive in its
variants and states, in light and dark. It is the reference to look at, and it is tested, so a
change to a primitive that alters how it looks fails local checks (`pnpm build:local`) until the new
look is accepted on purpose.

**Where it is.** Preview deployments and staging: `<host>/design-system`. Local: run `pnpm dev` and
open `http://localhost:3000/design-system`. **Production answers 404** (`VERCEL_ENV` or
`VERCEL_TARGET_ENV` is `production`; staging reports `VERCEL_ENV=preview`, so it shows the catalog).
The guard is `isDesignSystemCatalogEnabled()` in `apps/web/src/app/design-system/catalog-enabled.ts`,
called by the route layout at request time (`dynamic = "force-dynamic"`, so a build cannot freeze the
answer). `src/proxy.ts` excludes `design-system` from the locale matcher, because the page has no
locale and English-only copy. After a production deploy, open `/design-system` once and confirm 404.

**How it is built.** `apps/web/src/app/design-system/_catalog/registry.ts` lists the sections
(`CATALOG_SECTIONS`) and the runtime exports with nothing to draw (`NON_VISUAL_EXPORTS`).
`registry.test.ts` fails when `@idcr/ui` or `@idcr/ui/theme` gains or loses an export that the
registry does not account for, so a new primitive cannot ship without a section. `Catalog.tsx` maps
every section id to a renderer; a missing one fails type-check. Overlays (select, dialogs, menus,
tooltip, toast) render a trigger marked `data-catalog-open="<section id>"`; the tests open them.
The registry declares how many triggers a section draws in `overlay.states` (default 1; the confirm dialog has 3, the toast 2). The specs run one test per declared state, titled
`overlay <id> #<index>`, so each test keeps the same time budget however many states a section has.
Each test first asserts that the page draws exactly `states` triggers, so adding a trigger without
updating the registry (or the reverse) fails the check.

**The check.** `pnpm design-system:check` (needs Docker and a prior `pnpm --filter @idcr/web build`)
starts two `next start` servers from that build (one normal, one with `VERCEL_ENV=production`) and
runs `apps/web/e2e/design-system/` in the pinned `mcr.microsoft.com/playwright:v<version>-noble`
image, forced to `linux/amd64` so every machine renders with the same Chromium. On each run the
wrapper asks the OS for two distinct free ports (skipping privileged and reserved ports), verifies
that its own `next start` child bound each port before probing HTTP (retrying with a fresh port on
`EADDRINUSE` so a run never talks to another run's server), and prints the chosen ports to stdout
(`design-system-check: using app port <app>, prod port <prod>`), so multiple worktrees can run the
check at the same time without colliding. Set `DESIGN_SYSTEM_APP_PORT` / `DESIGN_SYSTEM_PROD_PORT`
when you want explicit fixed ports (validated and rejected immediately if already in use). The tag
comes from the root `@playwright/test` pin in code; root `pnpm.overrides` (`"$@playwright/test"`)
and `apps/web/src/utils/__tests__/playwright-version.test.ts` (alongside `design-system-check.test.mjs`)
keep `@playwright/test`, `playwright`, and `playwright-core` in exact lockstep across root,
`@idcr/web`, and `@idcr/admin` (`ICR-162`). It runs two projects (`ds-desktop` 1440x900, `ds-mobile` 375x812 with touch) and, for each
theme:

- one element screenshot per section, one viewport screenshot per open overlay state, and one
  keyboard-focus screenshot, compared against the baselines in
  `apps/web/e2e/design-system/__screenshots__/<project>/` (the comparison is strict: colour
  threshold 0.05, zero differing pixels);
- an axe scan (WCAG 2.0/2.1/2.2 A and AA tags) of the whole page, and of every open overlay state
  limited to the open overlay's own element (the registry's per-overlay `scope` selector, which
  matches only that element and never a static one such as an inline Notice; the test asserts it
  matches exactly one visible element before scanning it: the page behind it is the same
  as in the closed-page scan, and rescanning it per state timed out under load), failing on any
  serious or critical violation, with no rule disabled and nothing excluded;
- a popup lifecycle test (`popup-lifecycle.spec.ts`): after a Select or DropdownMenu closes (mouse or
  keyboard, Escape or picking an option) nothing stays `inert`, focus is back on the trigger and
  another control can be clicked. The `inert` marking lives in `packages/ui/src/inert-outside.ts`,
  whose ref callback returns a cleanup because Radix composes refs and React then never calls it
  with `null`. It also covers a Select inside a Dialog (the catalog's "Edit profile" dialog): the
  first Escape closes only the listbox, the second closes the Dialog, `body` pointer-events are
  restored and the page is clickable;
- a tooltip interaction test (`tooltip.spec.ts`, ICR-259): verifies both hover (opens on hover,
  closes on Escape) and real keyboard `Tab` focus from the top of the page across both projects and
  both themes. Focusing an off-screen trigger scrolls it into view and delivers a deferred browser
  `scroll` event on the next frame, which Radix's capture-phase `window` `scroll` listener would
  otherwise treat as a dismissal; `packages/ui/src/components/tooltip/Tooltip.tsx` guards against
  that single zero-movement focus-scroll (`< 1px` trigger rect delta while focused) so the tooltip
  stays open on `Tab` while still closing on `Escape`, `Tab` blur, and genuine user scroll;
- the production guard: the same build answers 200 normally and 404 with `VERCEL_ENV=production`.

`pnpm build:local` ends with this check and is the authoritative merge check
(`docs/architecture/local-checks.md`). `.github/workflows/design-system.yml` runs the same check
manually via `workflow_dispatch` (ICR-262 / Yoke Spec DL-627) when invoked on GitHub Actions.

**Reading a failure.** The Playwright report is `apps/web/playwright-report` (CI uploads it as the
`design-system-report` artifact; open it with `pnpm exec playwright show-report` from `apps/web`).
For a screenshot failure it shows the expected, actual and diff images side by side. A violation is
printed with the rule id, impact and the failing selectors. Fix an axe finding in the primitive, not
in the catalog.

**Updating baselines.** When a visual change is intended, run `pnpm design-system:update` (it passes
`--update-snapshots` inside the same image), look at the changed PNGs in the diff, and commit them
with the change. Never update baselines to make an unexpected diff go away, and never generate them
outside the image: a baseline from another OS or browser build never matches. Both commands accept
extra Playwright arguments, for example `pnpm design-system:check --grep badge`.

**Dark badge baselines.** A badge colour mistake between `muted` and `secondary` shows in light
only: in dark those two tokens are the same colour, so their dark screenshots match by design.

**Limits.** Hover is not shown (it has no static form); keyboard focus is shown on one button. The
screenshot and axe baselines open the tooltip by hover, while `tooltip.spec.ts` exercises both hover
and keyboard `Tab` focus. Animations are off in the tests (`reducedMotion` plus Playwright's
screenshot defaults).

## 11. Automated local guardrails (ICR-244)

All design-system checks run locally as part of `pnpm test:local` and `pnpm build:local` (zero
automatic triggers in `.github/workflows/*.yml`, guarded by `workflow-triggers.test.ts` — see
`docs/architecture/local-checks.md`).

| Command / Script                                                                                    | Wired into             | What it enforces                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm verify:design-system`                                                                         | `pnpm test:local`      | Runs `tasks/specs/design-system/verify-artifacts.mjs` (static contrast, `tokens.css` ↔ `styles.css` parity, rendered Chromium hit targets) followed by the Vitest design-system guardrails across all 3 packages                                                                                                                                                                                       |
| `packages/ui/src/design-tokens.test.ts`                                                             | `verify:design-system` | Full `packages/ui/src` scan (incl. `theme/` & `fonts.ts`): `next-intl` ban, `text-destructive` ban, raw palette ban, bare white/black (`ds-allow: media-overlay`), arbitrary color/font-size bans, color literals outside `brand.ts`, RSC safety, layers/shadows/motion                                                                                                                                |
| `packages/ui/src/brand.test.ts`                                                                     | `verify:design-system` | `BRAND_COLORS` & `BRAND_DARK_COLORS` hex parity against `:root` and `.dark` in `tokens.css`, WCAG AA contrast on light/dark pairs, `BRAND_FONTS` (no Inter/Roboto), `hexToRgba`                                                                                                                                                                                                                        |
| `apps/web/src/design-tokens.test.ts`                                                                | `verify:design-system` | 7-line `globals.css` + real `@tailwindcss/postcss` compile check (`.z-modal`/`.shadow-card` present, zero `.z-50`/`.shadow-black\/20`/`.z-\d+`, empirical `.test.js`/`__tests__`/`test-utils` exclusion), cross-tree `src/` + `lib/` token & color-literal scans (`ds-allow:`), dynamic `@idcr/ui` duplicate-primitive check (`components/ui` limited to `icon-card`, `motion`), layers/shadows/motion |
| `apps/admin/src/design-tokens.test.ts`                                                              | `verify:design-system` | 7-line `globals.css` + real `@tailwindcss/postcss` compile check, cross-tree `src/` token & color-literal scans (`ds-allow:` for Google "G" mark), dynamic `@idcr/ui` duplicate-primitive check (no `components/ui`, sole wrapper `shell/sidebar.tsx:Sidebar`), `PageHeader`/loading/`Spinner` invariants                                                                                              |
| `apps/web/src/templates/templates.brand.test.ts` & `registry.test.ts` & `verify-built-css.test.mjs` | `verify:design-system` | Email brand-token assertions, `/design-system` catalog completeness against `@idcr/ui` + `@idcr/ui/theme` exports, and unit tests for `scripts/verify-built-css.mjs`                                                                                                                                                                                                                                   |
| `node scripts/verify-built-css.mjs`                                                                 | `pnpm build:local`     | Post-build scan of every compiled `.css` bundle under `apps/web/.next/static/` and `apps/admin/.next/static/` asserting `.z-modal` + `.shadow-card` present, zero `.z-50` / `.shadow-black\/20` / numeric `.z-\d+`, and zero dynamically computed `packages/ui` test-only utility classes                                                                                                              |
| `pnpm design-system:check`                                                                          | `pnpm build:local`     | Live `/design-system` catalog screenshots, axe WCAG 2.0/2.1/2.2 A/AA, popup lifecycle, tooltip focus, and production 404 guard in the pinned Playwright Docker image (§10)                                                                                                                                                                                                                             |

## See also

- `tasks/specs/ICR-18-design-system-website-admin.md` — the full spec (requirements, edge cases,
  testing strategy) this doc summarizes.
- `tasks/specs/ICR-18-design-system-website-admin.plan.md` — the checkpoint-by-checkpoint
  implementation plan.
- `tasks/specs/ICR-251-live-design-system-catalog-page.md` — the spec of the live catalog (§10).
- `apps/web/src/app/design-system/` and `apps/web/e2e/design-system/` — the catalog route and its
  Playwright suite; `.github/workflows/design-system.yml` — the manual `workflow_dispatch` job
  (local checks via `pnpm build:local` are authoritative).
- `tasks/specs/design-system/README.md` — the (historical) artifact bundle's own README (upload procedure, hand-authored vs. auto-synced distinction).
- `docs/architecture/monorepo-packages.md` — `@idcr/ui`'s raw-source/no-build posture, the `@source`
  scanner mechanics (§8), and why there's no Tailwind JS preset (§4).
- `docs/architecture/code-patterns-and-conventions.md` — the folder+barrel convention and the
  shadcn-derived-vs-hand-rolled seam this migration closes.
