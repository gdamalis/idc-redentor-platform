# ICR-249 plan: shadow, layering and motion tokens plus a reduce-motion rule

Spec: `tasks/specs/ICR-249-add-shadow-layering-and-motion.md`. Branch `feat/ICR-249-add-shadow-layering-and-motion`,
worktree `.claude/worktrees/ICR-249`. TDD: each checkpoint writes its failing test first, shows it
red, then makes it green. Never run a watch-mode test command. Commit messages end with the
session's trailer lines; headers ≤ 100 chars.

Before checkpoint 1: link `apps/web/.env.local` (and `apps/admin/.env.local` if present) from the
main checkout into the worktree (lessons, ICR-157), and `pnpm install`.

## 1. Tokens, TypeScript mirrors and `cn` (packages/ui)

- Files: `packages/ui/src/tokens.css`, `packages/ui/src/layers.ts` (new), `packages/ui/src/motion.ts`
  (new), `packages/ui/src/index.ts`, `packages/ui/src/cn.ts`, `packages/ui/src/tokens.test.ts`,
  `packages/ui/src/cn.test.ts`, `packages/ui/src/index.test.ts`.
- Red first: the `tokens.test.ts` cases (layer, duration and easing values in `:root`, none in `.dark`,
  the three `--shadow-*` literals and two `--default-transition-*` mappings in `@theme inline`, one
  `@utility z-<name>` per layer, the layer-order assertions), the four `cn` cases, the barrel cases.
- Then add the tokens exactly as in the spec (AC 1), the `@utility` blocks at top level of
  `tokens.css`, `--animate-highlight` on `var(--ease-gentle)`, the two TS modules, the barrel
  exports, and `extendTailwindMerge` in `cn.ts` (built from `ELEVATIONS` / `Z_LAYERS`).
- Verify: `pnpm --filter @idcr/ui test`, `pnpm --filter @idcr/ui type-check`, `pnpm --filter @idcr/ui lint`.
- Commit: `feat(ICR-249): add elevation, layer and motion tokens to @idcr/ui`

## 2. Reduce-motion rule (packages/ui)

- Files: `packages/ui/src/base.css`, `packages/ui/src/reduced-motion.test.ts` (new, node env).
- Red: the test reading `base.css` (block inside `@layer base`, `.animate-spin` excluded, six
  `!important` declarations, durations ≤ 0.01ms). Then add the block from the spec (AC 3, part 1).
- Verify: `pnpm --filter @idcr/ui test`.
- Commit: `feat(ICR-249): calm CSS animations and transitions under reduced motion`

## 3. Migrate `@idcr/ui` components

- Files: `packages/ui/src/components/{button,input,textarea,select,checkbox,card,dropdown-menu,sidebar,dialog,toast}/*.tsx`,
  `packages/ui/src/design-tokens.test.ts`, `packages/ui/src/components/input/Input.test.tsx`.
- Red: the source-scan cases (z allowlist, shadow allowlist, duration form, no `ease-[`, no
  `tw-animate-css` class), allowlists taken from the `@idcr/ui` exports; update `Input.test` to
  expect `shadow-card`.
- Then apply the migration map: Dialog backdrop `z-overlay`, panel `z-modal`; popovers `z-dropdown`;
  Toast viewport `z-toast`; Toast root drops its dead `animate-*`/`fade-*`/`slide-*` classes (keeps
  `transition-all` and the swipe translate classes); shadows per the map.
- Verify: `pnpm --filter @idcr/ui test type-check lint` (as three commands).
- Commit: `refactor(ICR-249): move @idcr/ui primitives onto named shadows and layers`

## 4. Migrate `apps/admin`

- Files: `apps/admin/src/components/shell/mobile-nav.tsx`, `components/content/entry-editor.tsx`,
  `components/content/rich-text/toolbar.tsx`, `components/content/rich-text/rich-text-editor.tsx`,
  `components/content/verse-picker.tsx`, `components/content/error-summary.tsx`,
  `app/[locale]/(app)/roles/permission-matrix.tsx`, `app/not-found.tsx`,
  `apps/admin/src/design-tokens.test.ts`, `components/content/error-summary.test.tsx`.
- Red: the admin source-scan cases; the error-summary reduce-motion case (`matchMedia` stub →
  `behavior: "auto"`).
- Then: `z-40` → `z-fixed`, `z-20` → `z-sticky`, toolbar and matrix `z-10` → `z-raised`, shadows per
  the map, `error-summary` picks `"auto"` under reduced motion.
- Verify: `pnpm --filter @idcr/admin test type-check lint`.
- Commit: `refactor(ICR-249): move admin onto named shadows and layers, calm its smooth scroll`

## 5. Web motion module

- Files: `apps/web/src/components/ui/motion/{MotionScope.tsx,index.ts,entrance.ts,entrance.test.ts,MotionScope.test.tsx}`.
- Red: `entrance.test.ts` (pure cases from the spec) and the `MotionScope` case reading
  `MotionConfigContext.reducedMotion === "user"`.
- Then: `MotionConfig reducedMotion="user"` around `LazyMotion`; `entrance.ts` with `entranceProps`,
  `entranceVariants`, `ENTRANCE_HIDDEN`, `ENTRANCE_SHOWN`, `INSTANT`; export them and keep
  `useReducedMotion` exported. `initial` must be identical in both branches (hydration).
- Verify: `pnpm --filter @idcr/web test -- src/components/ui/motion` (single run), `type-check`, `lint`
  (the `framer-motion` import ban still holds outside the module).
- Commit: `feat(ICR-249): render website entrances in their final state under reduced motion`

## 6. Migrate `apps/web`

- Files: the web components and routes listed in the spec's Change table, plus
  `apps/web/src/design-tokens.test.ts`, `PreviewBanner.test.tsx` and the four test files whose
  `vi.mock("@src/components/ui/motion")` factories need the new exports.
- Red: the web source-scan cases (z, shadow, duration, `ease-[`, dead classes, plus no `whileInView`
  / `initial={{ opacity` / numeric Framer `duration:` outside the motion module);
  `PreviewBanner.test` expects `z-banner`.
- Then: entrances through `entranceProps` (Header calls `useReducedMotion()` before its `variant`
  branch; OurMissionSection calls it once above the loop) and `entranceVariants` (OurMissionCta,
  dropping the dead `transition` key); `0.4` → `MOTION_DURATIONS.slow`, LikeButton `0.15` →
  `MOTION_DURATIONS.fast`; durations to `duration-(--duration-*)`; remove dead `animate-in` /
  `slide-*` / `fade-in` / `duration-500` from Navbar and ConsentBanner; shadows and layers per the map.
- Verify: `pnpm --filter @idcr/web test type-check lint`; then the full `rg` sweep from the spec's AC 2
  over `apps/*/src packages/ui/src` returns nothing.
- Commit: `refactor(ICR-249): move the website onto named shadows, layers and durations`

## 7. Design-artifact mirror

- Files: `tasks/specs/design-system/styles.css`, `tasks/specs/design-system/foundations/foundations.html`.
- Mirror the new `:root` tokens verbatim into `styles.css`; add the light-section "Elevación, capas y
  movimiento" swatches in the existing `name`/`val` format, each referencing its `var(--…)`.
- Verify: `cd tasks/specs/design-system && node verify-artifacts.mjs --no-measure` prints PASS (parity
  compared > 0 tokens, coverage and swatch values clean).
- Commit: `docs(ICR-249): mirror the layer and motion tokens into the design artifacts`

## 8. End-to-end spec

- Files: `apps/web/e2e/public/reduced-motion-and-layers.spec.ts`.
- Reduce-motion test on `/`, `/community`, one discovered `/predicas/<slug>` (skip, never fail, when
  none), with the no-scroll final-state poll, the ≤ 0.01 s transition/animation sweep (`.animate-spin`
  excepted), the highlight `background-size: 100% 100%` check, and the non-emulated control. Layers
  test on a discovered blog post: share dialog open, computed z-index values, toast-viewport and
  `z-dropdown` probes via `elementFromPoint`, probes removed. No Like clicks, no form submits; reuse
  the error-collection and `IGNORED_CONSOLE_ERRORS` pattern of `motion-lazy-features.spec.ts`.
- Verify: `pnpm --filter @idcr/web exec playwright test e2e/public/reduced-motion-and-layers.spec.ts --list`
  compiles; run it against a local `pnpm --filter @idcr/web build && start` when the local env renders
  content, otherwise it runs on the PR preview in QA.
- Commit: `test(ICR-249): add reduced-motion and stacking e2e checks for the website`

## 9. Documents, changeset, lessons (before the first gate)

- Files: `docs/architecture/design-system.md` (§2 pointer, new §4b, §8 deviations),
  `docs/architecture/bundle-size.md` ("The motion rule"), `.changeset/icr-249-elevation-layers-motion.md`
  (`"@idcr/ui": minor`, one plain-language paragraph), `tasks/lessons.md` (the tailwind-merge lesson,
  if confirmed in checkpoint 1).
- Verify: `pnpm format:check` on the touched files; re-read each doc against the final code.
- Commit: `docs(ICR-249): document elevation, layers, motion and the reduced-motion rule`

## 10. Full verification (AC 5) and built-CSS proof

- `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local` from the worktree root, all
  green.
- Built CSS of both apps (`apps/{web,admin}/.next/static/css/*.css`): contains `.z-toast` with
  `var(--z-toast)`, `--z-toast:100`, `.shadow-card` with the sm literal, a `prefers-reduced-motion`
  rule whose selector excludes `.animate-spin`; contains no `.z-\[`, `.shadow-sm`, `.duration-300`.
- Local smoke: dev server, DevTools "prefers-reduced-motion: reduce", `/` and `/community` show the
  hero and cards at once with the highlight drawn; without emulation the entrances still animate.
- `git -C <main checkout> status --porcelain` shows nothing from this run.
- No commit unless a fix was needed (`fix(ICR-249): …`).
