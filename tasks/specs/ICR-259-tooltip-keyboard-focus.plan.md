# ICR-259 plan: fix keyboard-focus Tooltip dismissal on focus-scroll and add catalog tests

Spec: `tasks/specs/ICR-259-tooltip-keyboard-focus.md`.
Worktree: `.claude/worktrees/ICR-259`, branch `fix/ICR-259-confirm-keyboard-focus-opens-the`.

## Checkpoint 1: fix `Tooltip` focus-scroll dismissal and add unit regression tests

- Files:
  - `packages/ui/src/components/tooltip/Tooltip.test.tsx`
  - `packages/ui/src/components/tooltip/Tooltip.tsx`
- Steps:
  1. Add unit tests in `Tooltip.test.tsx` covering:
     - `user.tab()` opens `[role="tooltip"]` and dispatching `document.dispatchEvent(new Event("scroll"))` with an unchanged trigger `getBoundingClientRect()` keeps `[role="tooltip"]` open;
     - after `user.tab()`, changing the trigger's mocked `getBoundingClientRect().top` (simulating a real user scroll) and dispatching `scroll` closes `[role="tooltip"]`;
     - after surviving a focus-scroll, `Escape` and tabbing away (`blur`) still close the tooltip;
     - when opened via `user.hover()`, `document.dispatchEvent(new Event("scroll"))` still closes it;
     - clicking the trigger (`pointerDown` / `click`) does not open the tooltip or arm the focus-scroll guard for a later hover;
     - consumer `onFocus` and `onBlur` props on the child trigger still run.
  2. Run `pnpm --filter @idcr/ui test` to confirm the new focus-scroll test fails on the old `Tooltip.tsx`.
  3. Update `packages/ui/src/components/tooltip/Tooltip.tsx` to control `TooltipPrimitive.Root` (`open={isOpen}`, `onOpenChange={handleOpenChange}`), track the focus-opened trigger and its viewport `top`/`left` rect, attach a capture-phase `window` `scroll` listener in `useIsomorphicLayoutEffect` while `isOpen` (registering before Radix `TooltipContentImpl`'s `useEffect`), and suppress only the synchronous close triggered by a no-movement (`< 1px`) ancestor scroll while focus remains on the trigger. Clear refs on `blur`, `pointerDown`, `Escape`, genuine scroll movement, and close; keep `TooltipProps`, styling, copy, and `delayDuration` unchanged.
- Verify:
  - `pnpm --filter @idcr/ui test` passes (all old + new `Tooltip.test.tsx` tests green).
  - `pnpm type-check` and `pnpm lint` pass.
- Commit: `fix(ICR-259): keep Tooltip open across focus-triggered scroll`

## Checkpoint 2: real-browser catalog e2e tests for tooltip hover and keyboard focus

- Files:
  - `apps/web/e2e/design-system/tooltip.spec.ts`
- Steps:
  1. Create `apps/web/e2e/design-system/tooltip.spec.ts` using `openCatalog`, `overlayScope`, `overlayTriggers`, `sections`, and `themes` from `./fixtures`.
  2. For each `theme` in `themes` (`light`, `dark`), define a `test.describe` with `test.use({ colorScheme: theme })` containing:
     - `tooltip opens on hover and closes on Escape`: hovers `[data-catalog-open="tooltip"]`, asserts the tooltip scope (`[data-radix-popper-content-wrapper]:has([role="tooltip"])`) is visible with text `"More information"`, presses `Escape`, asserts hidden.
     - `tooltip opens on keyboard Tab and closes on Escape, blur, and user scroll`: starts at the top of `/design-system`, loops up to 400 `page.keyboard.press("Tab")` presses until `document.activeElement?.getAttribute("data-catalog-open") === "tooltip"`, asserts `trigger` is focused, waits two `requestAnimationFrame` ticks so the browser's deferred focus-scroll event has fired, asserts the tooltip scope has count 1 and is visible with text `"More information"`, presses `Escape` and asserts hidden, presses `Shift+Tab` then `Tab` (waits two rAFs) and asserts visible, presses `Tab` (blur) and asserts hidden, presses `Shift+Tab` (waits two rAFs) and asserts visible, runs `window.scrollBy(0, -200)` and asserts hidden.
  3. Confirm `apps/web/e2e/design-system/{catalog,a11y,fixtures}.ts`, `apps/web/playwright.design-system.config.ts`, and all PNG baselines remain untouched.
- Verify:
  - `pnpm --filter @idcr/web build` succeeds.
  - `pnpm design-system:check --grep tooltip` passes in both `ds-desktop` and `ds-mobile` and both `light` and `dark` themes (covering `catalog.spec.ts` hover screenshots, `a11y.spec.ts` hover axe scans, and `tooltip.spec.ts` hover + keyboard `Tab` tests).
  - `pnpm type-check` and `pnpm lint` pass.
- Commit: `test(ICR-259): cover tooltip hover and keyboard Tab in catalog e2e suite`

## Checkpoint 3: documentation update

- Files:
  - `docs/architecture/design-system.md`
- Steps:
  1. In §10 ("The check"), add a bullet for `tooltip.spec.ts` documenting that the catalog suite verifies both hover and keyboard `Tab` focus (including focus-triggered scroll survival, `Escape`, blur, and genuine user scroll dismissal) and referencing the focus-scroll guard in `packages/ui/src/components/tooltip/Tooltip.tsx`.
  2. In §10 ("Limits"), replace "The tooltip is opened by hover in the tests." with an accurate note explaining that the screenshot/axe baselines open by hover while `tooltip.spec.ts` tests both hover and keyboard `Tab` focus.
- Verify:
  - `pnpm format:check` passes.
- Commit: `docs(ICR-259): document tooltip keyboard-focus guard and catalog tests`

## Checkpoint 4: changeset

- Files:
  - `.changeset/icr-259-tooltip-keyboard-focus.md`
- Steps:
  1. Create `.changeset/icr-259-tooltip-keyboard-focus.md` with `"@idcr/ui": patch` and a concise one-line summary (`ICR-259: keep shared Tooltip open when keyboard focus scrolls the trigger into view`).
- Verify:
  - `pnpm changeset status` lists `@idcr/ui` patch (cascading to `@idcr/web` and `@idcr/admin`).
- Commit: `chore(ICR-259): add patch changeset for @idcr/ui tooltip fix`

## Checkpoint 5: lesson (canon rule 15)

- `tasks/lessons.md` is gitignored (`.gitignore:55`), so never commit it.
- Record a brief lesson in `<mainRepoRoot>/tasks/lessons.md` (not in the worktree): jsdom does not scroll the viewport on `Tab`/`.focus()`, so Radix `Tooltip`'s capture-phase `window` scroll listener closing tooltips on focus-triggered scroll only reproduces in a real browser unless a unit test explicitly dispatches a `scroll` event after focus. The prevention is also encoded permanently in both `Tooltip.test.tsx` and `apps/web/e2e/design-system/tooltip.spec.ts`.
- No commit.

## Checkpoint 6: full local verification before the first gate

- Steps:
  1. Ensure `apps/web/.env.local` and `apps/admin/.env.local` are present in the worktree if needed for `pnpm build:local` (gitignored; verify `git status --porcelain` shows nothing untracked).
  2. Run `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` (which ends with the full `pnpm design-system:check` in Docker across all projects and themes).
  3. Verify `git diff --stat main...HEAD -- '*.png'` is empty (no screenshot baseline changed) and `git diff --stat main...HEAD -- apps/web/playwright.design-system.config.ts` is empty.
- Verify:
  - Every command exits 0 with zero failed or flaky Playwright tests.
- No commit (verification only).

## Production steps

None at release time and none outside it (spec § Production steps).
