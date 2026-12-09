# ICR-240: Tokens foundation, `@source` wiring and dark-mode WCAG contrast fixes

Ticket: https://linear.app/divinelab/issue/ICR-240 · Project: Shared Design System (`@idcr/ui`, P-ICR-6)
· QA: standard · Apps: `web` + `admin` (a `packages/**` change is live on both).

All contrast ratios below are WCAG 2.x relative-luminance ratios. They were computed with the same
maths as `tasks/specs/design-system/verify-artifacts.mjs` (`contrastRatio` / `contrastOverBase`).
A translucent background is composited over the named base first.

## Acceptance criteria reading

1. **AC1 — `tokens.css` is complete and every token is mapped in `@theme inline`.**
   `packages/ui/src/tokens.css` gains these tokens. Each one gets an HSL triplet in `:root` and in
   `.dark`, plus a `--color-<name>: hsl(var(--<name>));` line in `@theme inline`, following the §3a
   `--destructive-text` precedent:
   - **The 7 derived tokens of `design-system.md` §3**, copied unchanged from that table (they already
     sit in `styles.css`): `--gold`, `--status-active-fg/-bg`, `--status-occ-fg/-bg`,
     `--status-inactive-fg/-bg`.
   - **12 semantic feedback tokens**: `--{info,warning,success,review}-{fg,bg,border}`. Each `-bg` and
     `-border` value is a translucent wash (`H S% L% / a`), the same pattern as `--status-*-bg`.
     Values:

     | Token              | Light                | Dark                 | fg on bg, over card / background (light · dark) |
     | ------------------ | -------------------- | -------------------- | ----------------------------------------------- |
     | `--info-fg`        | `214 80% 34%`        | `214 90% 74%`        | 7.121 / 6.826 · 6.469 / 6.963                   |
     | `--info-bg`        | `214 90% 50% / 0.1`  | `214 90% 55% / 0.16` |                                                 |
     | `--info-border`    | `214 90% 50% / 0.35` | `214 90% 60% / 0.4`  |                                                 |
     | `--warning-fg`     | `32 85% 28%`         | `38 90% 66%`         | 6.282 / 6.034 · 7.478 / 8.040                   |
     | `--warning-bg`     | `38 92% 50% / 0.14`  | `38 92% 50% / 0.16`  |                                                 |
     | `--warning-border` | `38 92% 45% / 0.45`  | `38 92% 55% / 0.4`   |                                                 |
     | `--success-fg`     | `160 70% 24%`        | `160 60% 62%`        | 5.955 / 5.714 · 7.340 / 7.918                   |
     | `--success-bg`     | `160 60% 40% / 0.12` | `160 60% 45% / 0.16` |                                                 |
     | `--success-border` | `160 60% 36% / 0.4`  | `160 60% 50% / 0.4`  |                                                 |
     | `--review-fg`      | `270 55% 40%`        | `270 80% 78%`        | 7.420 / 7.110 · 6.184 / 6.632                   |
     | `--review-bg`      | `270 70% 55% / 0.1`  | `270 70% 60% / 0.18` |                                                 |
     | `--review-border`  | `270 60% 50% / 0.35` | `270 70% 65% / 0.4`  |                                                 |

     The implementer may fine-tune a value, but every fg-on-bg pair must stay at 4.5:1 or above over
     both `--card` and `--background`, in both themes.

   - **`.dark` overrides for `--chart-1..5`**, each at 3:1 or above (WCAG 1.4.11, graphical) against
     dark `--card` and `--background`. Light `--chart-1/-4/-5` also darken, because AC4 checks every
     chart pair in both themes (see Assumptions):

     | Token       | Light (new)               | Light ratio card/bg | Dark          | Dark ratio card/bg |
     | ----------- | ------------------------- | ------------------- | ------------- | ------------------ |
     | `--chart-1` | `12 76% 56%` (was 61%L)   | 3.572 / 3.415       | `220 70% 55%` | 3.681 / 3.933      |
     | `--chart-2` | `173 58% 39%` (unchanged) | 3.318 / 3.172       | `160 60% 45%` | 6.624 / 7.078      |
     | `--chart-3` | `197 37% 24%` (unchanged) | 9.935 / 9.499       | `30 80% 55%`  | 6.575 / 7.025      |
     | `--chart-4` | `43 74% 40%` (was 66%L)   | 3.309 / 3.164       | `280 65% 60%` | 4.152 / 4.436      |
     | `--chart-5` | `27 87% 46%` (was 67%L)   | 3.422 / 3.272       | `340 75% 55%` | 3.994 / 4.268      |

   - **The 5 dead Tailwind v3 tokens are renamed** to the v4 namespaces (checked against the current
     Tailwind v4 docs, `tailwindcss.com/docs/theme`: `--text-*`, `--tracking-*`, `--leading-*`):
     `--tracking-snug: -0.011em`, `--text-2xs: 0.625rem`, `--leading-tighter: 1.1`, plus
     `--text-3xl` / `--text-4xl`. **Decided** by the product ruling of 2026-12-09 ("dead v3 type
     tokens keep Tailwind default sizes", `owner-brief-pending.md`): `--text-3xl` / `--text-4xl` take
     the Tailwind defaults `1.875rem` / `2.25rem`, which changes no rendered pixel. The design values
     are recorded as a deviation in `design-system.md` §8 (see Assumptions and the ruling below).
   - **Dark `--destructive-text` moves from `0 84.2% 65%` to `0 84.2% 68%`.** With the AC3 swap,
     ghost buttons (`hover:bg-accent`) would put `hover:text-destructive-text` on dark `--accent` at
     4.429:1, below AA. At 68%L that pair is 4.861:1. Every other pair improves: 5.576:1 on card,
     5.958:1 on background.

2. **AC2 — `@source` in both apps.** Add `@source "../../../../packages/ui";` (four `../`, resolved
   relative to the stylesheet, per the Tailwind v4 "Detecting classes in source files" docs) to
   `apps/web/src/app/globals.css` and `apps/admin/src/app/globals.css`, right after the two
   `@import` lines. The two files stay byte-identical. `pnpm build:local` is green for both apps.
   Tailwind already skips gitignored paths (`node_modules`) by default.
3. **AC3 — no unsafe foreground `text-destructive`, and semantic tokens in `notice.tsx` /
   `status-chip.tsx`.**
   - All 25 lines that match `(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])` in `apps/admin/src`
     change to `text-destructive-text`, keeping the same variant prefix (`hover:`, `focus:`).
     `apps/web/src` has none today. `bg-destructive*`, `border-destructive*` and
     `text-destructive-foreground` stay as they are.
   - `Notice`. `info`, `warning` and `success` become `border-<v>-border bg-<v>-bg text-<v>-fg`, with
     no `dark:` classes: the tokens switch with `.dark`. `error` becomes
     `border-destructive/50 bg-destructive/10 text-destructive-text dark:border-destructive/60 dark:bg-destructive/15`.
     The wash stays and only the text changes.
   - `status-chip.tsx`. `draft` uses the warning tokens, `changed` the info tokens and `published` the
     success tokens. The pill is `border-<v>-border bg-<v>-bg text-<v>-fg` and the dot is `bg-<v>-fg`.
   - `NeedsReviewChip` uses the review tokens. `MissingEnChip` uses the warning tokens.
   - When AC3 is done, neither file contains a raw `blue|amber|emerald|purple-<n>` class.
4. **AC4 — `node verify-artifacts.mjs` prints `PASS`.**
   - `styles.css` mirrors every new and changed token value in `:root` and `.dark`.
   - `foundations/foundations.html` gains a swatch for each of the 12 feedback tokens, in both the light
     and dark sections. Its existing gate `checkFoundationsTokenCoverage` / `…Values` requires this.
   - In `foundations/foundations.html`, the chart, `--destructive-text`, gold and status swatches are
     updated:
     - they show the new values;
     - "(no dark override)" is dropped from the dark chart swatches;
     - the "derivado — no está en tokens.css" notes are removed.
   - `CONTRAST_PAIRS` gains these entries:
     - the 4 feedback fg-on-bg pairs, each over `card` and over `background` (8 entries, 4.5);
     - `--chart-1..5` on `card` and on `background` (10 entries, 3.0);
     - the `Notice` error pair: `destructive-text` on `destructive` with alpha `{light: 0.1, dark: 0.15}`,
       over `background` and over `card` (2 entries);
     - the `ActionMenu` focus pair: `destructive-text` on `destructive/0.1` over `popover`;
     - the ghost-hover pair: `destructive-text` on `accent`.

     Status-chip dots use the fg token, so their 3:1 is covered by the fg-on-bg entry.

   - A new `checkTokensCssParity` makes the gate fail when a token value declared in both `styles.css`
     and `packages/ui/src/tokens.css`, in `:root` or `.dark`, differs between the two files.

5. **AC5 — browser QA.**
   - On `previewAdmin`, in light and in dark mode, QA confirms that these are clearly legible:
     - `Field` error text;
     - all four `Notice` variants;
     - the `StatusChip` pills (draft, changed, published), `NeedsReviewChip` and `MissingEnChip`;
     - destructive `ActionMenu` items, at rest and focused;
     - destructive ghost "Remove" buttons, at rest and hovered.
   - On `preview` (`apps/web`), the site builds and renders with no visual change: same heading sizes
     and no unstyled components. The QA stage runs this; there are no committed Playwright specs in
     Phase 1 (`CLAUDE.md`).
6. **AC6 — the verification stack is green.**
   - `pnpm type-check`, `pnpm lint`, `pnpm test:local` and `pnpm build:local` all pass.
   - `.changeset/icr-240-tokens-foundation.md` records `"@idcr/ui": patch` and `"@idcr/admin": minor`.

## Files to add or change, and tests

### Production files

- `packages/ui/src/tokens.css`. AC1 in full: the new tokens, the `.dark` chart block, the light chart
  darkening, the namespace renames and dark `--destructive-text` at 68%L. Each change gets a short
  comment naming `design-system.md` §3 or §3d.
- `apps/web/src/app/globals.css` and `apps/admin/src/app/globals.css`. Add the `@source` line
  (AC2).
- `apps/admin/src/components/ui/notice.tsx` and `apps/admin/src/components/content/status-chip.tsx`
  (AC3).
- The 25 `text-destructive` lines (AC3). They are in:
  - `components/ui/{field,notice,action-menu}.tsx`;
  - `components/content/{editorial/platform-user-field,editorial/author-picker-field,sortable-list,sermons/sermon-pickers,sermons/sermon-embedded-media-node-view,sermons/sermon-pdf-status-card,rich-text/rich-text-editor,media/media-upload-panel,entry-editor}.tsx`;
  - `app/[locale]/(app)/roles/{role-list,permission-matrix}.tsx`;
  - `app/[locale]/(app)/users/{invite-dialog,user-table}.tsx`.
- `tasks/specs/design-system/styles.css`. Mirror the tokens and update the header comment: the
  derived tokens now ship in `tokens.css`.
- `tasks/specs/design-system/foundations/foundations.html`. Update the swatches (AC4).
- `tasks/specs/design-system/verify-artifacts.mjs`. The new `CONTRAST_PAIRS` entries and
  `checkTokensCssParity` (AC4).
- `packages/ui/package.json`. Add the devDependency `@types/node` at `^24.10.0`, the same as
  `apps/admin`, so the new `node:fs` test type-checks. Update `pnpm-lock.yaml` to match.
- `.changeset/icr-240-tokens-foundation.md`, a new file (AC6).

### Tests, and how each fails on the old code

- **`packages/ui/src/tokens.test.ts`** (new, Vitest, reads `tokens.css` through `node:fs`). It checks:
  1. Each of the 19 new tokens is declared in `:root` and `.dark` and mapped as
     `--color-<n>: hsl(var(--<n>))` in `@theme inline`.
  2. `.dark` declares `--chart-1..5`.
  3. `@theme inline` has no `--letter-spacing-*`, `--font-size-*` or `--line-height-*`, and does
     declare `--tracking-snug`, `--text-2xs`, `--text-3xl`, `--text-4xl` and `--leading-tighter`.
  4. A small WCAG helper, computed from `tokens.css` itself, shows these pairs clear their threshold in
     both themes:
     - the feedback, chart and destructive-text pairs listed in AC4;
     - the 3 status pairs, over card;
     - gold, over card and background.

  _Fails on old code:_ none of the 19 tokens exists, `.dark` has no `--chart-*`, the v3 names are
  present, light `--chart-4` is 1.67:1 and dark `--destructive-text` on `--accent` is 4.429:1.

- **`apps/admin/src/design-tokens.test.ts`** (new, a source-tree invariant). It checks:
  1. No file under `apps/admin/src` matches the unsafe `text-destructive` regex from AC3.
  2. `notice.tsx` and `status-chip.tsx` contain no `(blue|amber|emerald|purple)-\d{2,3}` class.
  3. `apps/admin/src/app/globals.css` contains `@source "../../../../packages/ui";`.

  _Fails on old code:_ 25 matches, raw palette classes in both files, and no `@source`.

- **`apps/web/src/design-tokens.test.ts`** (new). The same unsafe-`text-destructive` scan over
  `apps/web/src`, plus the `@source` check on `apps/web/src/app/globals.css`.
  _Fails on old code:_ the `@source` line is missing. The scan is a regression guard and already
  passes.
- **`apps/admin/src/components/content/primitives.test.tsx`** (changed). It asserts these classes:
  - `StatusChip` for each status: pill `bg-<v>-bg` / `text-<v>-fg`, dot `bg-<v>-fg`;
  - `NeedsReviewChip`: `text-review-fg`;
  - `MissingEnChip`: `text-warning-fg`;
  - each `Notice` variant: `text-<v>-fg`, and `text-destructive-text` for `error`;
  - the `Field` error `<p role="alert">`: `text-destructive-text`.

  _Fails on old code:_ the old classes are the raw palette ones, and `text-destructive`.

- **`verify-artifacts.mjs`** is the artifact gate, not a unit test. Before `styles.css` changes, the
  new `CONTRAST_PAIRS` entries fail with "token(s) missing" or light chart ratios below 3:1. The
  parity check passes on old code: it is a drift guard.

## Assumptions

- **The type-scale choice is "no rendered pixel changes", decided by the 2026-12-09 ruling below.**
  `--text-3xl`
  is `1.875rem` and `--text-4xl` is `2.25rem` (the Tailwind v4 defaults).
  - 12 `text-3xl` / `text-4xl` usages exist today. Examples: `apps/web` Typography h1/h2,
    SectionHeader, BlogSection, the error pages, and the `apps/admin` dashboard h1. All of them
    render Tailwind's defaults now, because the v3 names are ignored.
  - AC5 requires no visual regressions on `apps/web`, and `design-system.md` §7 states that fixing
    the namespaces "changes no rendered pixel".
  - `foundations.html`'s labels "h1 · --text-4xl (2.5rem, custom)" and "h2 · --text-3xl (1.75rem,
    custom)" become a recorded deviation in `design-system.md` §8.
  - Settled by AC5, `design-system.md` §7 and the 2026-12-09 ruling.
- **The light chart colours are darkened as well as the dark ones overridden.** AC4 requires every
  chart pair to pass "in both light and dark modes", but light `--chart-1/-4/-5` are 2.97, 1.60 and
  1.95:1 on `--background` today. No app uses `chart-*` (grep: zero consumers), so no rendered pixel
  changes. Only lightness moves; hue and saturation stay. Settled by AC4 and the grep.
- **The dark chart hues follow the shadcn dark chart set**, with chart-1 lifted from 50% to 55%L so it
  clears 3:1 with margin. Settled by AC1's 3:1 requirement.
- **Dark `--destructive-text` goes from 65% to 68%L.** Without it, the AC3 swap would leave
  ghost-button hover text at 4.429:1 on dark `--accent`, which fails AC5's "clearly legible in both
  themes". Settled by AC3/AC5 and the computed ratio. The light value is unchanged: 5.960:1 on
  `--accent`.
- **Feedback borders and status dots are not gated on their own.**
  - A `Notice` or chip is identified by its wash, icon and text, so its border is decorative and
    WCAG 1.4.11 does not require it.
  - The status dot repeats the text label ("never colour alone", `F-editor-ux-decisions.md` §2.1).
    It uses the fg token, which is already at 4.5:1 or above on its bg.
  - Settled by WCAG 1.4.11 and the chip's own comment.
- **`hover:` and `focus:text-destructive` count as foreground text** and become
  `…:text-destructive-text`. The `Notice` error keeps its `bg-destructive/10` wash. Settled by AC3
  ("all 25 foreground-text usages", which is exactly the 25-line count) and the scout's count.
- **Feedback tokens are translucent washes, not opaque swatches.** This mirrors the existing
  `--status-*-bg` pattern of `design-system.md` §3. Settled by §3.
- **The changeset is `@idcr/ui: patch` plus `@idcr/admin: minor`.**
  - The `@idcr/ui` patch is AC6's literal requirement and matches the ICR-18 §3a precedent.
  - `@idcr/admin` changes visibly, and `commitType` is `feat`, which maps to `minor` in
    `docs/architecture/versioning.md`.
  - `@idcr/web` gets the cascaded patch through `updateInternalDependencies`.
  - Settled by AC6 and `versioning.md`.
- **`@source` points at the package root** (`../../../../packages/ui`), not at `src/`, because AC2
  quotes that string. Scanning `CHANGELOG.md` can add a few stray utilities at most, which is
  harmless. Settled by AC2.
- **The `@types/node` devDependency in `packages/ui` is types only.** It does not change runtime or
  bundles. It is needed because `packages/ui/tsconfig.json` type-checks `src/**/*.ts`, tests
  included. Settled by `packages/ui/tsconfig.json`.
- **The P-ICR-6 standing answer does not apply to this ticket.** That answer covers the
  `apps/web` dark-mode toggle, pointer-aware hit targets and brand hex exports, and those belong to
  the sibling tickets ICR-241/242/37/243/244. ICR-240 adds none of them, and `apps/web` still has
  no `.dark` toggle. Settled by `owner-brief-pending.md` (2026-12-09 ICR-240 entry) and the
  ticket's Out of scope.

## Ruling on the type sizes (decided 2026-12-09)

**Do `--text-3xl` / `--text-4xl` take the design-system values or the Tailwind defaults?**

- **Reading A:** `1.75rem` / `2.5rem`, the design-system values from
  `foundations.html`. This makes the tokens live as designed. Every `text-4xl` heading grows from
  36px to 40px and every `text-3xl` heading shrinks from 30px to 28px, on both apps, about 12 sites.
  That includes the public website, which conflicts with AC5's "no visual regressions".
- **Reading B:** `1.875rem` / `2.25rem`, the Tailwind defaults. The tokens move to valid v4
  namespaces with no pixel change, and the design spec records a deviation.

**Ruling: Reading B.** Recorded in `.yoke/runs/_project/owner-brief-pending.md` (2026-12-09 ICR-240,
"dead v3 type tokens keep Tailwind default sizes"): the tokens are renamed to `--text-3xl` /
`--text-4xl` at `1.875rem` / `2.25rem`, the design values are recorded as a deviation in
`design-system.md` §8, and the wrong "zero consumers" claim in §7 is corrected.

## Documents to update

- **`docs/architecture/design-system.md`**:
  - §2: `globals.css` now carries `@source`, and both files are still byte-identical.
  - §3: the derived tokens now ship in `tokens.css`.
  - §3a: dark `--destructive-text` is now 68%L, with the new ratios.
  - §3c: new table rows for the feedback, chart, `Notice` error, `ActionMenu` focus and ghost-hover
    pairs.
  - A new §3d, "Semantic feedback tokens and chart palette", holding the value tables from AC1.
  - §6: `@source` is done.
  - §7: remove the two fixed defects (the dead v3 tokens and the missing chart `.dark`), and correct
    the "zero consumers" claim for `text-3xl` / `text-4xl`.
  - §8: record the type-scale deviation (Reading B, per the 2026-12-09 ruling).
- **`docs/architecture/monorepo-packages.md` §8**: rewrite "Tailwind class scanning — deliberately not
  set up yet" to say that `@source` is set up in both apps, and why.
- **`docs/architecture/code-patterns-and-conventions.md` §3.3**: add a status note. Feedback and status
  colour now has semantic tokens (`info`, `warning`, `success`, `review`); use them instead of raw
  `blue-*`, `amber-*`, `emerald-*` and `purple-*`.
- **`tasks/specs/design-system/README.md`**: no wording change is needed. It already says `styles.css`
  is verbatim from `tokens.css`, which this ticket makes true again.

## Production steps

### At release time

None.

### Not at release time

None.
