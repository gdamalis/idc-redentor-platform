# ICR-259: Confirm keyboard focus opens the shared Tooltip in a real browser

Ticket: https://linear.app/divinelab/issue/ICR-259 (Bug, `fix`, size small, risk standard)
Branch: `fix/ICR-259-confirm-keyboard-focus-opens-the`, from `main` at `8c83b3a`.

## Root cause (verified in real Chromium)

Reproduced against a production build of `/design-system` in the pinned Playwright Docker image
(`mcr.microsoft.com/playwright:v1.61.0-noble`), across both projects (`ds-desktop` 1440x900 and
`ds-mobile` 375x812 with `hasTouch: true`) and both themes (`light` and `dark`):

1. Tabbing from the top of `/design-system` reaches `[data-catalog-open="tooltip"]` (section 29 of 32) on Tab #119, and programmatic `trigger.focus()` from the top also focuses it.
2. Because the trigger starts below the viewport, the browser synchronously scrolls it into view
   (`scrollY` jumps to `10081` on desktop / `13598` on mobile), queues an asynchronous `scroll`
   event for the next rendering frame, and dispatches `focus`.
3. `@radix-ui/react-tooltip`'s `TooltipTrigger.onFocus` opens the tooltip (`data-state="instant-open"`),
   and `TooltipContentImpl`'s `useEffect` registers
   `window.addEventListener("scroll", handleScroll, { capture: true })`, which unconditionally calls
   `onClose()` whenever `event.target.contains(trigger)`.
4. On the next rendering frame (~7–12 ms later), the browser dispatches the deferred `scroll` event
   from the focus-induced scroll (`scrollY` is unchanged: still `10081` / `13598`). Radix's
   `handleScroll` immediately closes the tooltip (`data-state="closed"`, `[role="tooltip"]`
   unmounted) while the trigger still holds keyboard focus.
5. When the trigger is already inside the viewport before `Tab` or `.focus()` (no focus-induced
   scroll), or in jsdom (`Tooltip.test.tsx`, which never scrolls on focus), the tooltip stays open.

This is a real accessibility bug affecting any keyboard user tabbing down a scrollable page (such
as `apps/admin` content editors, sortable lists, media fields, and rich-text toolbars, as well as
`/design-system`) whenever the focused `<Tooltip>` trigger starts off-screen. Therefore the **fix**
branch of AC2 applies.

## 1. Reading of the acceptance criteria

1. **"A real-browser test presses Tab until a tooltip trigger has focus and asserts the tooltip is
   visible."**
   A new Playwright spec `apps/web/e2e/design-system/tooltip.spec.ts` (run by
   `pnpm design-system:check` in the pinned Chromium Docker image across both `ds-desktop` and
   `ds-mobile` and both `light` and `dark` themes) loads `/design-system` from the top, presses real
   `Tab` keys until `[data-catalog-open="tooltip"]` has focus, waits two animation frames so the
   browser's deferred focus-triggered `scroll` event has fired, and asserts the trigger is still
   focused and the tooltip (`[role="tooltip"]` inside the registry's `tooltip` overlay scope) is
   visible with text `"More information"`.
2. **"If that test fails, the shared Tooltip is fixed so keyboard focus opens it, and the test
   passes. If it passes without changes, the reason the earlier attempts failed is written in the
   design-system docs."**
   The Tab test fails deterministically on the current code (reproduced above in all 4
   project/theme combinations). `packages/ui/src/components/tooltip/Tooltip.tsx` is fixed so
   keyboard focus opens the tooltip and keeps it open across the browser's focus-triggered scroll
   event, without breaking dismissal on genuine user scroll, `Escape`, blur, pointer leave, click,
   or another tooltip opening. After the fix, both the real-browser Playwright test and new jsdom
   regression tests pass.
3. **"The catalog's tooltip tests cover both hover and keyboard focus."**
   Existing hover coverage in `catalog.spec.ts` (`overlay tooltip #0` screenshots) and `a11y.spec.ts`
   (`overlay tooltip #0` axe scans) remains unchanged with zero baseline churn, and
   `apps/web/e2e/design-system/tooltip.spec.ts` explicitly tests both hover (opens on hover, closes
   on `Escape`) and keyboard focus (opens on real `Tab` across focus-scroll, stays visible, closes
   on `Escape`, closes on `Tab` blur, and closes on genuine user scroll) in both themes and both
   projects.

## 2. Files to add or change, and tests

| File                                                  | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | How it fails on the old code                                                                                                                                                                                                                                         |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/ui/src/components/tooltip/Tooltip.tsx`      | Control `TooltipPrimitive.Root` via `open={isOpen}` / `onOpenChange={handleOpenChange}` and guard against Radix's focus-scroll self-dismissal: on `Trigger` `onFocus` (cleared on `blur`, `pointerDown`, or a microtask if focus did not open the tooltip), capture the trigger element and its viewport `getBoundingClientRect()` `top`/`left` when focus opens the tooltip; while `isOpen`, attach a capture-phase `window` `scroll` listener in `useIsomorphicLayoutEffect` (guaranteed to register before `TooltipContentImpl`'s `useEffect` listener). When a `scroll` event targets an ancestor containing the trigger and the trigger's viewport `top`/`left` moved by `< 1px` since focus, suppress that single synchronous `onOpenChange(false)` call (resetting the guard immediately and via `queueMicrotask` as a safety net). Any genuine scroll (`>= 1px` movement), `Escape`, `blur`, `pointerDown`, click, or hover leave closes normally. Public `TooltipProps`, copy, styling, and `delayDuration` are unchanged. | On the old code, `Tooltip` renders uncontrolled `<TooltipPrimitive.Root>` with no focus-scroll guard; Radix's capture-phase `window` `scroll` listener closes the tooltip ~7–12 ms after focus whenever focusing an off-screen trigger caused the browser to scroll. |
| `packages/ui/src/components/tooltip/Tooltip.test.tsx` | Add Vitest regression tests: (1) after `user.tab()`, dispatching `document.dispatchEvent(new Event("scroll"))` with unchanged trigger rect keeps `[role="tooltip"]` open; (2) after `user.tab()`, moving the trigger's mocked `getBoundingClientRect().top` and dispatching `scroll` closes `[role="tooltip"]`; (3) after surviving a focus-scroll, `Escape` and `Tab` blur still close the tooltip; (4) when opened by hover, `scroll` still closes it; (5) mouse click (`pointerDown`) does not open or leak focus-scroll suppression to a later hover; (6) consumer `onFocus`/`onBlur` handlers on the child trigger still run.                                                                                                                                                                                                                                                                                                                                                                                                  | Test (1) fails on the old code: `document.dispatchEvent(new Event("scroll"))` triggers Radix's `handleScroll`, which immediately unmounts `[role="tooltip"]`.                                                                                                        |
| `apps/web/e2e/design-system/tooltip.spec.ts`          | Add real-browser catalog tests for both `light` and `dark` themes (automatically running in both `ds-desktop` and `ds-mobile`): (a) `opens on hover and closes on Escape`; (b) `opens on keyboard Tab and closes on Escape, blur, and user scroll` — tabs from the top of `/design-system` until `[data-catalog-open="tooltip"]` has focus, waits two `requestAnimationFrame` ticks for the deferred focus-scroll event to flush, asserts focus + visible tooltip `"More information"`, verifies `Escape` closes it, re-focuses via `Shift+Tab` + `Tab` and verifies `Tab` blur closes it, re-focuses via `Shift+Tab` and verifies `window.scrollBy(0, -200)` (genuine user scroll) closes it.                                                                                                                                                                                                                                                                                                                                      | Test (b) fails on the old code in all 4 project/theme combinations: after two animation frames the browser's deferred focus-scroll event has fired, Radix has closed the tooltip (`data-state="closed"`), and `expect(tooltip).toBeVisible()` fails.                 |
| `docs/architecture/design-system.md`                  | Update §10 ("The check" and "Limits") to document `tooltip.spec.ts` (hover + keyboard `Tab` coverage) and the Radix focus-scroll cause/guard in `Tooltip.tsx`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Stale docs (currently say "The tooltip is opened by hover in the tests" and do not list `tooltip.spec.ts`).                                                                                                                                                          |
| `.changeset/icr-259-tooltip-keyboard-focus.md`        | Add `@idcr/ui` `patch` changeset (`fix` -> `patch`, cascades to `@idcr/web` and `@idcr/admin`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Required by `docs/architecture/versioning.md` for `fix` commits.                                                                                                                                                                                                     |

### Verification constraints

- No screenshot baseline under `apps/web/e2e/design-system/__screenshots__/` changes (`git diff --stat main...HEAD -- '*.png'` is empty).
- `apps/web/playwright.design-system.config.ts` (`retries: 0`) and `apps/web/e2e/design-system/{catalog,a11y,fixtures}.ts` are unchanged, so existing hover screenshot and axe coverage stay intact.
- No time-based heuristics (`setTimeout` / elapsed-ms windows) are used in the fix: comparing the trigger's viewport rect (`< 1px` delta) is deterministic and immune to CPU load.
- `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` (which runs `pnpm design-system:check`) all pass.

## Assumptions

1. **Fix applies to `Tooltip`, not `SidebarTooltipItem`.** `SidebarTooltipItem`
   (`packages/ui/src/components/sidebar/SidebarTooltip.tsx`) wraps `TooltipPrimitive.Root` directly
   for the collapsed sidebar rail. Leaving it untouched keeps the change strictly inside the ticket's
   stated scope ("In scope: the shared Tooltip and its catalog tests"). Source: ticket Scope / Out of
   scope and `yoke` scope rules.
2. **Hover baselines stay hover-driven; keyboard focus is tested in a dedicated `tooltip.spec.ts`.**
   Changing `openOverlay` in `fixtures.ts` to focus instead of hover would alter the focus ring in
   existing `*-overlay-tooltip-0.png` baselines and drop hover coverage from `catalog.spec.ts` and
   `a11y.spec.ts`. Keeping `openOverlay` on hover and adding `tooltip.spec.ts` (following the
   `popup-lifecycle.spec.ts` pattern) satisfies AC1 and AC3 with zero baseline churn. Source:
   ticket AC3, `apps/web/e2e/design-system/popup-lifecycle.spec.ts`, and
   `docs/architecture/design-system.md` §10.
3. **Single `@idcr/ui` patch changeset.** The ticket commit type is `fix`, which maps to `patch`
   under `docs/architecture/versioning.md`. Naming `@idcr/ui` automatically cascades a patch bump
   to both `@idcr/web` and `@idcr/admin` via Changesets' `updateInternalDependencies: "patch"`.
   Source: `docs/architecture/versioning.md` and `.changeset/config.json`.
4. **No SSR warning from layout effect.** `Tooltip` is `"use client"` and is server-rendered on
   `/design-system` and in `apps/admin`; guarding `useLayoutEffect` via
   `typeof globalThis.document !== "undefined" ? React.useLayoutEffect : React.useEffect` avoids
   React's SSR warning while guaranteeing pre-`useEffect` capture registration in browsers and jsdom.
   Source: React SSR rules and `apps/web/src/app/design-system/page.tsx`.
5. **Post-merge QA targets both staging hosts.** Because `packages/ui/**` changes,
   `yoke.config.json` (`qa.apps` and `merge.postMergeQa.byPath`) routes QA to both `staging`
   (`staging.idcredentor.org/design-system`) and `stagingAdmin`
   (`staging.ministerio.idcredentor.org`). Source: `yoke.config.json`.

## Documents to update

- `docs/architecture/design-system.md` §10 ("The check" and "Limits"): add the `tooltip.spec.ts`
  bullet (hover + keyboard `Tab` focus coverage and the `Tooltip.tsx` focus-scroll guard) and update
  the "Limits" sentence that currently states the tooltip is opened only by hover.

## Production steps

### At release time

None.

### Not at release time

None.
