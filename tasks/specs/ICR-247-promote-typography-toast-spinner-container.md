# ICR-247: Promote Typography, Toast, Spinner, Container, Divider, SectionHeader into `@idcr/ui`

Ticket: [ICR-247](https://linear.app/divinelab/issue/ICR-247). Plan:
[ICR-247-promote-typography-toast-spinner-container.plan.md](./ICR-247-promote-typography-toast-spinner-container.plan.md).
Binding owner answers: `.yoke/runs/_project/owner-brief-pending.md` (2026-12-11 ICR-247) and the
ticket comment of 2026-12-11.

Six web-local primitives move from `apps/web/src/components/ui/` into `packages/ui/src/components/`
(folder + barrel, `interface` props, `cn()`), exported from the RSC-safe root barrel. The website
renders the same pixels; the only deliberate visual change is the admin media-picker badge going
from 10px to 11px (owner-accepted).

## 1. Reading of each acceptance criterion

1. **`@idcr/ui` exports the six, each with unit tests, including light and dark token classes.**
   The root barrel `packages/ui/src/index.ts` exports `Typography`, `Toast` (+ `ToastProvider`,
   `ToastViewport`, `ToastTitle`, `ToastDescription`, `ToastClose`, `ToastAction`), `Toaster`,
   `useToast`, `toast`, `Spinner`, `Container`, `Divider`, `SectionHeader` and their prop types.
   Each component folder has a `*.test.tsx`. "Light and dark token classes" is read as: every test
   asserts the component's colour classes are semantic tokens (`text-foreground`,
   `text-muted-foreground`, `border-border`, `bg-background`, `bg-primary`, `bg-destructive`,
   `text-destructive-foreground`, `bg-muted/50`, …) and that no raw palette class or hex value is
   present. Those tokens resolve in both themes because `tokens.test.ts` already proves each is
   declared in `:root` and `.dark`; the component tests add an explicit check that every token they
   use appears in both blocks of `tokens.css` (one shared helper, see §2).
2. **`apps/web/src/components/ui/` no longer contains the six; every website import uses
   `@idcr/ui`.** The folders `typography/`, `toast/`, `toaster/`, `loading-spinner/`, `container/`,
   `divider/`, `section-header/` and the file `apps/web/src/hooks/use-toast.ts` are deleted. No file
   under `apps/web` imports `@src/components/ui/{typography,toast,toaster,loading-spinner,container,divider,section-header}`
   or `@src/hooks/use-toast`. `icon-card/` and `motion/` stay (IconCard is app-local, see
   Assumptions A4).
3. **No arbitrary font size remains in `apps/*/src` or `packages/ui/src`; the replacement is a named
   step of the type scale.** Read as Tailwind class syntax: no `text-[<n>px|rem|em]`,
   `text-[length:…]` or `[font-size:…]` in `.ts`/`.tsx` under those roots. Every `text-[11px]` and
   the admin `text-[10px]` badge become `text-2xs`, the scale's named 11px step (`--text-2xs:
0.6875rem`). Inline `font-size:` declarations inside HTML-email, sermon-PDF, featured-card and
   offline-page template strings are not Tailwind classes and are out of reach of the type scale
   (Assumption A6).
4. **`@radix-ui/react-toast` is declared only in `packages/ui/package.json`.** Added there, removed
   from `apps/web/package.json`; `apps/admin` and the root never declare it. `pnpm-lock.yaml`
   follows.
5. **Browser check (light + dark, 1440 + 375) of `/`, `/community`, `/blog/[slug]`,
   `/predicas/[slug]` shows no visual change in headings, dividers, spinners or toasts against
   staging.** Per the owner answer: the tester captures a **staging baseline before merge**, compares
   the PR preview against it, and after merge compares staging against the same baseline. Plan
   checkpoint 8 holds the exact procedure.
6. **`pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local` are green.**

## 2. Files to add or change, and tests

### Tokens

| File                             | Change                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/ui/src/tokens.css`     | `--text-2xs: 0.625rem` → `0.6875rem` (11px). **No** `--text-2xs--line-height`: verified with Tailwind 4.1.17 that `text-2xs` then emits only `font-size: var(--text-2xs)`, exactly like `text-[11px]` emits only `font-size: 11px`, so line height stays inherited and the 9 swapped sites keep their pixels. Update the comment above it. |
| `packages/ui/src/tokens.test.ts` | `expect(theme["text-2xs"]).toBe("0.6875rem")`, and `expect(theme["text-2xs--line-height"]).toBeUndefined()` with a comment why. **Fails on old code:** old value is `0.625rem`.                                                                                                                                                            |

### New `@idcr/ui` components (`packages/ui/src/components/`)

| Path                                                                 | Content                                                                                                                                                                                                                                                                                                                                                                                                                     | RSC    |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `typography/{Typography.tsx,index.ts,Typography.test.tsx}`           | Moved verbatim from web (same `component` union, same 12 variant class strings), plus two variants: `display: "font-serif text-5xl md:text-6xl font-bold leading-tight text-foreground"` (the existing home-hero heading style in `Header.tsx`) and `small: "font-sans text-2xs text-muted-foreground"`. A JSDoc block above `VARIANT_STYLES` lists the scale. Export `Typography`, `TypographyProps`, `TypographyVariant`. | safe   |
| `divider/{Divider.tsx,index.ts,Divider.test.tsx}`                    | Verbatim move + ported test.                                                                                                                                                                                                                                                                                                                                                                                                | safe   |
| `container/{Container.tsx,index.ts,Container.test.tsx}`              | Verbatim move (`sizeMap`, `HTMLProps<HTMLDivElement>` minus `size`).                                                                                                                                                                                                                                                                                                                                                        | safe   |
| `section-header/{SectionHeader.tsx,index.ts,SectionHeader.test.tsx}` | Verbatim move; imports `Typography` from `../typography`.                                                                                                                                                                                                                                                                                                                                                                   | safe   |
| `spinner/{Spinner.tsx,index.ts,Spinner.test.tsx}`                    | `LoadingSpinner` renamed `Spinner`. Drops `"use client"` and `next-intl`: new required prop `readonly label: string` renders in the `sr-only` span. `size`, `fullScreen`, `className` and the SVG markup are unchanged, **including the invalid `fill="currentFill"`** (Assumption A5). Export `Spinner`, `SpinnerProps`.                                                                                                   | safe   |
| `toast/Toast.tsx`                                                    | Verbatim move of web `Toast.tsx` (`"use client"`, cva variants, Radix toast).                                                                                                                                                                                                                                                                                                                                               | client |
| `toast/use-toast.ts`                                                 | Verbatim move of `apps/web/src/hooks/use-toast.ts` (`"use client"`), type import repointed to `./Toast`. Exports `useToast`, `toast`, `reducer`.                                                                                                                                                                                                                                                                            | client |
| `toast/Toaster.tsx`                                                  | Verbatim move (`"use client"`), imports from `./Toast` and `./use-toast` (relative, so the store singleton is one module).                                                                                                                                                                                                                                                                                                  | client |
| `toast/index.ts`                                                     | Barrel: Toast parts, `Toaster`, `useToast`, `toast`, types `ToastProps`, `ToastActionElement`. `reducer` is not re-exported.                                                                                                                                                                                                                                                                                                | —      |
| `toast/{Toast.test.tsx,use-toast.test.ts}`                           | See tests below.                                                                                                                                                                                                                                                                                                                                                                                                            | —      |

`packages/ui/src/index.ts`: add the six export groups (no `"use client"` in the barrel).
`packages/ui/package.json`: add `"@radix-ui/react-toast": "^1.2.7"` (same range web used).
`packages/ui/src/test-utils/tokens.ts` (new, test-only helper): `expectTokensInBothThemes(classNames: string)`
extracts semantic colour token names from a class string (`(bg|text|border|ring|fill)-<token>`,
alpha suffix stripped) and asserts each exists in both `:root` and `.dark` of `tokens.css`.
Reuses the block parser approach of `tokens.test.ts` (copy the 15-line `parseBlocks`/`declarations`
pair into the helper and import it from `tokens.test.ts` too, so there is one parser).

### Tests and how each fails on the old code

All new component tests fail on the old code because the modules do not exist in `packages/ui`.

| Test                                    | Asserts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------- | --------------- | --------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `typography/Typography.test.tsx`        | Ported web assertions (serif h1–h3, sans h4+/body, no `gray-*`, no margins). New: `display` renders `font-serif text-5xl md:text-6xl`, `small` renders `text-2xs text-muted-foreground`; a table test pins every one of the 12 existing variant class strings to its current value (pixel guard); token helper for each variant.                                                                                                                                                                                                                                                                   |
| `divider/Divider.test.tsx`              | Ported web test + token helper on `border-border`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `container/Container.test.tsx`          | `sm`/`md`/default map to `max-w-3xl`/`max-w-5xl`/`max-w-6xl`, `mx-auto px-4`, passes through props and merges `className`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `section-header/SectionHeader.test.tsx` | Renders `headingAs` element (default `h2`) with the `h1` variant classes, the `bg-primary` bar, the description; token helper.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `spinner/Spinner.test.tsx`              | `label` text is in an `sr-only` span; SVG `aria-hidden`; `sm` → `w-4 h-4`, `lg` → `w-6 h-6`; `fullScreen` adds `h-screen`; source has no `next-intl` import.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `toast/Toast.test.tsx`                  | Rendering `<Toaster/>` then calling `toast({ title, description })` inside `act` shows the title/description; default variant has `bg-background text-foreground border-border`, `variant: "destructive"` has `bg-destructive text-destructive-foreground`; close button removes it from view; token helper on both variants.                                                                                                                                                                                                                                                                      |
| `toast/use-toast.test.ts`               | `reducer`: `ADD_TOAST` caps at `TOAST_LIMIT` (1), `UPDATE_TOAST` merges by id, `DISMISS_TOAST` sets `open:false` for one or all, `REMOVE_TOAST` removes one or all.                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `packages/ui/src/index.test.ts` (new)   | Every new name above is a defined export of `./index`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `packages/ui/src/design-tokens.test.ts` | Directory count `>= 26`; RSC-safe list adds `typography/Typography.tsx`, `divider/Divider.tsx`, `container/Container.tsx`, `section-header/SectionHeader.tsx`, `spinner/Spinner.tsx`; new test: `toast/{Toast.tsx,Toaster.tsx,use-toast.ts}` **do** start with `"use client"`; new test: no `next-intl` import under `components/`; new test: no arbitrary font size (regex below) in `src/**` non-test files; new test: `package.json` declares `@radix-ui/react-toast`. Old code fails on the count, missing files, the `text-[11px]` in `Sidebar.tsx`/`Avatar.tsx`, and the missing dependency. |
| `apps/web/src/design-tokens.test.ts`    | New test: none of the seven retired folders exists under `components/ui/`, `src/hooks/use-toast.ts` is gone, and no source imports `@src/components/ui/(typography                                                                                                                                                                                                                                                                                                                                                                                                                                 | toast | toaster | loading-spinner | container | divider | section-header)`or`@src/hooks/use-toast`. Retired-deps list adds `@radix-ui/react-toast`and`class-variance-authority`. New test: no arbitrary font size in `src/**`and`lib/**`. Old code fails on all three. |
| `apps/admin/src/design-tokens.test.ts`  | New test: no arbitrary font size in `src/**`; `package.json` has no `@radix-ui/react-toast`. Old code fails on the six admin hits.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

Arbitrary font-size regex (same in all three files):
`/(?<![\w-])(?:[\w-]+:)*text-\[(?:length:)?[\d.]+(?:px|rem|em)\]|\[font-size:[^\]]+\]/g`

### `apps/web` repointing (about 40 files)

- Every `import { X } from "@src/components/ui/<one of the six>"` becomes `import { X } from "@idcr/ui"`
  (merge into an existing `@idcr/ui` import line where one exists). Includes the RSC
  `apps/web/lib/content/rich-text/presets.tsx` and `apps/web/src/app/[locale]/layout.tsx` (Toaster).
- `ContactForm.tsx`, `SubscribeBanner.tsx`: `<LoadingSpinner size="sm" />` →
  `<Spinner size="sm" label={t("status.sr-loading")} />` (both already hold a root `t`; the locale
  key exists in both locales, so the screen-reader text is unchanged).
- `ShareButton.tsx`: `toast` from `@idcr/ui`; `text-[11px]` → `text-2xs`.
- `icon-card/IconCard.tsx`: `Typography` from `@idcr/ui`; stays in `apps/web`.
- `ShareButton.test.tsx`: replace `vi.mock("@src/hooks/use-toast", …)` with a partial mock
  `vi.mock("@idcr/ui", async (importOriginal) => ({ ...(await importOriginal<typeof import("@idcr/ui")>()), toast: vi.fn() }))`
  and import `toast` from `@idcr/ui`.
- `app/[locale]/layout.metadata.test.ts`: replace the `@src/components/ui/toaster` mock with the same
  partial-mock shape returning `Toaster: () => null`.
- Delete the seven folders and `src/hooks/use-toast.ts` (and `src/hooks/` if then empty).
- `apps/web/package.json`: remove `@radix-ui/react-toast` and `class-variance-authority` (the scout
  and a grep found `Toast.tsx` the only web user of cva). `pnpm install` updates the lockfile.

### Arbitrary font sizes → `text-2xs`

`apps/admin/src/components/content/verse-picker.tsx:380`,
`…/sermons/sermon-embedded-media-node-view.tsx:144`, `…/media/media-library-view.tsx:457`,
`…/media/media-picker.tsx:398` (was `text-[10px]`), `…/site/fixed-identity-meta.tsx:54`,
`…/site/shared-location-card.tsx:58,63`, `apps/web/…/ShareButton.tsx:287`,
`packages/ui/src/components/sidebar/Sidebar.tsx:73`, `packages/ui/src/components/avatar/Avatar.tsx:14`
(+ `Avatar.test.tsx:62` expectation → `text-2xs`). A full-tree grep on 2026-12-11 found no other
arbitrary font-size class.

### Edge cases checked

- **Toast store singleton.** `useToast`/`toast` keep module-level state. `Toaster` imports
  `./use-toast` and the barrel re-exports the same file; with `optimizePackageImports: ["@idcr/ui"]`
  Next rewrites barrel imports to that same file, so `ShareButton`'s `toast()` and the mounted
  `Toaster` share one store. The preview check of the copy-link toast (checkpoint 8) proves it live.
- **`tailwind-merge` and `text-2xs`.** Verified: `twMerge("text-sm text-2xs text-muted-foreground")`
  keeps `text-2xs` as a font size and the colour separately, so `cn()` overrides behave. A custom
  `text-display` token would be misread as a colour, which is why `display` uses Tailwind's
  built-in sizes.
- **Tailwind scanning.** Both apps already `@source "../../../../packages/ui"`, so classes used only
  inside the moved components are still generated.
- **RSC.** Typography, Divider, Container, SectionHeader and Spinner carry no `"use client"` and no
  hooks, so `presets.tsx` and server pages keep importing them directly.

## Assumptions

- **A1. `small` is the 11px step.** `small` renders `font-sans text-2xs text-muted-foreground`, the
  Typography face of the new `2xs` step. Source: the owner answer adds `display`, `small` and `2xs`
  without sizes; the existing variants already cover 14px (`body2`) and 12px muted (`caption`), so a
  14px or 12px `small` would duplicate one. Cheap to change before merge; no call site uses it yet.
- **A2. `display` copies the home hero heading.** `font-serif text-5xl md:text-6xl font-bold
leading-tight text-foreground`, from `apps/web/src/components/shared/header/Header.tsx:35`. No
  call site is switched to it in this ticket (no call-site change, per the owner answer).
- **A3. No `--text-2xs--line-height`.** Adding one would change line height at the 9 swapped sites;
  `text-[11px]` sets none. Source: Tailwind 4.1.17 compile check (spec §2) and the owner's "no pixel
  change".
- **A4. IconCard stays in `apps/web`.** It wraps `MotionScope`/`m.div` from the website's
  `components/ui/motion` (lazy `motion` features), which `@idcr/ui` does not ship. Source: owner
  answer 2026-12-11; recorded in `design-system.md` §5.
- **A5. Spinner SVG kept byte-for-byte, including `fill="currentFill"`.** That value is invalid SVG and
  browsers ignore it, so the arc inherits `fill-current` from the `<svg>`. Changing it is a visual
  change to spinners, which criterion 5 forbids; the fix belongs in a follow-up (reported, not filed
  by this ticket).
- **A6. Template `font-size:` declarations are not "arbitrary font sizes".** Inline CSS in
  `apps/*/src/templates/*.template.ts`, `utils/predica/{helpers,featuredCard}.ts`,
  `service/content/sermons/pdf-html.ts` and `lib/pwa/offline-html.ts` renders in email clients,
  Puppeteer PDFs and a static offline page where Tailwind tokens do not exist. Source: criterion 3
  names the Tailwind replacement ("a named step of the type scale"); the ticket counts "9 uses",
  which matches the Tailwind sites only.
- **A7. Spinner `label` is required.** Every caller must pass localized text, so `@idcr/ui` never
  falls back to a hardcoded language. Source: owner answer (label prop like `Pagination`'s required
  `labels`).
- **A8. Changeset bumps.** `@idcr/ui` minor and `@idcr/web` minor (`feat` → minor per
  `docs/architecture/versioning.md`), `@idcr/admin` patch (one badge 10px → 11px plus class swaps).
- **A9. Criterion 5 slugs.** The tester picks one blog post slug and one sermon slug that exist on
  both staging and the preview (both read the same content), records them with the baseline, and
  reuses them after merge.

## Documents to update

- `docs/architecture/design-system.md`
  - §4 diagram and "Current reality": 20 → 26 shared primitives, list the six, Toast/Toaster/use-toast
    as `"use client"` modules, IconCard and motion the only web-local UI left.
  - New §4a "Type scale": the 14 Typography variants (element default, classes, size at mobile and
    `md`), the `2xs` step (11px), and the rule "no arbitrary font sizes; use a scale step".
  - §5 migration table: Toast, Divider, Typography, Container, SectionHeader rows → **Migrated
    (ICR-247)**; add a Spinner row (was `LoadingSpinner`, now takes `label`); IconCard row → stays
    app-local (motion dependency, owner ruling 2026-12-11).
  - §6 Radix paragraph: `@radix-ui/react-toast` now in `packages/ui`; `apps/web` dropped it and
    `class-variance-authority`.
  - §8: `--text-2xs` deviation — design value 0.625rem (10px), shipped 0.6875rem (11px) per owner
    answer 2026-12-11; replace the "nothing used them" sentence for `--text-2xs`.
- `docs/architecture/monorepo-packages.md` §`.` export list: 26 primitives, the six added, Toast
  modules in the `"use client"` list, the five RSC-safe ones in the RSC list.
- `docs/architecture/code-patterns-and-conventions.md` §3.4 and the cva/const-map table: note that
  `Typography`, `Toast` and `Container` now live in `@idcr/ui` (ICR-247).
- `CLAUDE.md` (repo root) monorepo-layout paragraph: add the six to the `@idcr/ui` primitive list.
- `.changeset/icr-247-promote-web-primitives-into-idcr-ui.md` (new).

## Production steps

### At release time

None.

### Not at release time

None.
