# ICR-256 — Escape in a select inside a dialog closes the dialog and freezes the page

Ticket: ICR-256 (Bug, `fix`). Branch `fix/ICR-256-escape-in-a-select-inside`. Plan:
[`ICR-256-escape-in-select-inside-dialog.plan.md`](./ICR-256-escape-in-select-inside-dialog.plan.md).

## Context

Radix overlays coordinate through `@radix-ui/react-dismissable-layer`: one module-level stack of open
layers decides which layer is on top (only the top one reacts to Escape and outside clicks) and which
layer restores `document.body.style.pointerEvents` when the last layer with
`disableOutsidePointerEvents` closes. Each installed copy of that package has its own stack. Today
`pnpm-lock.yaml` holds four copies, one per overlay family in `@idcr/ui`:

| Overlay (resolved today)                                   | dismissable-layer | focus-scope |
| ---------------------------------------------------------- | ----------------- | ----------- |
| `@radix-ui/react-dialog` 1.1.23                            | 1.1.19            | 1.1.16      |
| `@radix-ui/react-dropdown-menu` 2.2.1 → `react-menu` 2.2.1 | 1.2.1             | 1.3.1       |
| `@radix-ui/react-select` 2.4.4                             | 1.2.4             | 1.3.4       |
| `@radix-ui/react-tooltip` 1.4.4                            | 1.2.4             | 1.3.4       |
| `@radix-ui/react-toast` 1.2.15                             | 1.1.11            | —           |

A Select opened inside a Dialog is therefore on top in its own stack _and_ the Dialog is on top in
its own: both close on Escape, and the two copies each saved and restored the body's pointer-events
at different moments, so the body keeps `pointer-events: none`. The declared ranges
(`^1.1.23`, `^2.2.1`, `^1.2.7`) already allow newer versions; the lockfile is simply stale.

**Registry check (2026-12-12, `pnpm view`, owner's standing rule):** current `latest` is
react-dialog 1.3.4, react-dropdown-menu 2.2.4 (→ react-menu 2.2.4), react-select 2.4.4,
react-tooltip 1.4.4, react-toast 1.3.4. Every one of these pins exactly
`@radix-ui/react-dismissable-layer` 1.2.4, `react-focus-scope` 1.3.4 (where used),
`react-portal` 1.2.3, `react-presence` 1.1.13, `react-primitive` 2.2.3 and `react-focus-guards`
1.2.2. The official changelogs (`radix-ui/primitives`, `packages/react/*/CHANGELOG.md`) list no
breaking change from our versions to these: dialog 1.2.0 explicitly fixes "nested, portalled layers
being unusable inside a modal layer"; 1.3.0 only widens optional prop types to accept `undefined`;
1.3.2/menu 2.2.2 replace the `aria-hidden` package with `@radix-ui/utils/aria-hidden`, which still
marks hidden elements with `data-aria-hidden` (verified in `@radix-ui/utils@0.0.5`
`dist/aria-hidden.mjs`, `hideOthers(…, markerName = "data-aria-hidden")`), so
`packages/ui/src/inert-outside.ts` keeps working. The upgrade is clean, so **no pnpm override**.
(The website's Releases page stops at 2026-07-20; the per-package changelogs on GitHub are the
current official notes.)

## 1. Reading of the acceptance criteria

1. **Escape closes only the Select.** In admin, sermon editor → "Agregar cita" → "Crear cita nueva"
   → open the book Select (`apps/admin/src/components/content/verse-picker.tsx`, inside
   `picker-dialog.tsx`, both built on `@idcr/ui` `Dialog`/`Select`) → Escape: the listbox closes,
   the dialog (`role="dialog"`) is still open and focus returns to the Select trigger. Proven by a
   real-Radix jsdom test in `@idcr/ui`, a real-browser Playwright test on the web app's catalog
   (same `@idcr/ui` code, which also covers "on both apps"), and acceptance QA on the admin preview
   along the exact path above.
2. **Second Escape closes the dialog; page clickable.** After the second Escape the dialog is gone,
   `document.body.style.pointerEvents` is `""` (not `none`), nothing is `[inert]`, and a click on an
   unrelated control goes through with no reload. Same three proofs.
3. **One dismissable-layer copy, guarded.** `pnpm-lock.yaml` contains exactly one version of
   `@radix-ui/react-dismissable-layer`, and each of the five overlays `@idcr/ui` depends on (dialog,
   dropdown-menu via react-menu, select, tooltip, toast) resolves to that version. A Vitest test in
   `packages/ui` reads the lockfile and fails, naming the offending packages and versions, if this
   drifts. Per the owner's phase-0 decision the check covers all five overlays, not only Dialog and
   Select. It also asserts a single `@radix-ui/react-focus-scope` version (same module-level stack
   problem for nested focus traps; true after the upgrade at no cost).
4. **Verification stack green**: `pnpm type-check`, `pnpm lint`, `pnpm test:local`,
   `pnpm build:local` (which ends with `pnpm design-system:check`, the Dockerised screenshot + axe +
   popup-lifecycle suite).

## 2. Files to add or change, and the tests

| File                                                                                         | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | How it fails on the old code                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/ui/package.json`                                                                   | `@radix-ui/react-dialog` `^1.1.23` → `^1.3.4`; `@radix-ui/react-dropdown-menu` `^2.2.1` → `^2.2.4`; `@radix-ui/react-toast` `^1.2.7` → `^1.3.4`. Select (`^2.4.4`) and tooltip (`^1.4.4`) are already at `latest`; leave them. Other Radix deps (avatar, checkbox, label, slot, tabs, toggle-group) carry no dismissable layer and stay as they are.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | —                                                                                                                                                                                                                                                                                                                                                                                                         |
| `pnpm-lock.yaml`                                                                             | Regenerated by `pnpm install` (no manual edits, no override). Afterwards only `dismissable-layer@1.2.4` and `focus-scope@1.3.4` remain.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | —                                                                                                                                                                                                                                                                                                                                                                                                         |
| `packages/ui/src/radix-layers.lockfile.test.ts` (new, `// @vitest-environment node`)         | Reads `../../../pnpm-lock.yaml` (path from `import.meta.url`/`__dirname`, as `design-tokens.test.ts` does). No YAML dependency: line-based parse of the lockfile v9 format. (a) Collect every distinct `@radix-ui/react-dismissable-layer@<ver>` and `@radix-ui/react-focus-scope@<ver>` key under `packages:`; expect exactly one each. (b) From the `importers:` → `packages/ui` block, read the resolved version of each of the five overlays; in `snapshots:`, follow its `@radix-ui/react-dismissable-layer` dependency (for dropdown-menu, through its `@radix-ui/react-menu` dependency); expect every one to equal the single version from (a). Fail messages list package → version so drift is obvious. Also assert `lockfileVersion: '9.0'` so a format change fails loudly instead of passing vacuously, and assert each overlay was actually found (no silent zero-match pass). | Old lockfile has four dismissable-layer versions and three focus-scope versions; (a) and (b) fail.                                                                                                                                                                                                                                                                                                        |
| `packages/ui/src/nested-overlays.radix.test.tsx` (new)                                       | Real Radix in jsdom, modelled on `inert-outside.radix.test.tsx` (same `inert` shim, `settle()` helper, `userEvent`). Fixture: `@idcr/ui` `Dialog` (open via trigger) containing a `Select` and a `DropdownMenu`, plus an outside button. Tests: (1) open dialog, open Select, Escape → listbox gone, dialog still present, focus on the Select trigger; Escape again → dialog gone, `document.body.style.pointerEvents` is `""`, `[inert]` count 0, focus back on the dialog trigger, outside button receives a click (handler spy called). (2) Same with the DropdownMenu (menu closes alone, then dialog).                                                                                                                                                                                                                                                                                 | On the old lockfile both Escape presses reach the dialog's separate layer stack, so the dialog closes on the first Escape (assertion "dialog still present" fails). The implementer runs this test _before_ the upgrade to record the red result (checkpoint 1). If jsdom does not reproduce the old failure, record that in the PR; the lockfile test and the browser test below are then the red proof. |
| `apps/web/src/app/design-system/_catalog/sections/overlays.tsx`                              | Inside the existing catalog "Edit profile" `DialogContent`, add one labelled `Select` (for example "Role", 2–3 items, trigger marked `data-catalog-open="dialog-select"`). Realistic form field; no redesign of Dialog or Select.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | —                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/e2e/design-system/popup-lifecycle.spec.ts`                                         | New test "Select inside a Dialog closes on its own": open `[data-catalog-open="dialog"]`, open `[data-catalog-open="dialog-select"]`, Escape → listbox hidden, dialog visible; Escape → dialog hidden, `document.body.style.pointerEvents` is `""`, then the existing `expectPageInteractive` (no `[inert]`, focus on the dialog trigger, theme-toggle click goes through).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | On the old lockfile the first Escape closes the dialog too ("dialog visible" fails) and the page stays unclickable (theme-toggle click times out).                                                                                                                                                                                                                                                        |
| `apps/web/e2e/design-system/__screenshots__/{ds-desktop,ds-mobile}/catalog.spec.ts/*dialog*` | The "dialog open" viewport baselines change because the dialog now shows the Select. Regenerate **only** those, with the documented Docker command (`pnpm design-system:update`), and inspect every other diff.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                                                                                         |
| `packages/ui/src/inert-outside.ts`                                                           | Comment only: Radix now marks hidden elements through its internal `@radix-ui/utils/aria-hidden` (still `data-aria-hidden`), not the `aria-hidden` package.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | —                                                                                                                                                                                                                                                                                                                                                                                                         |
| `.changeset/icr-256-radix-single-layer.md` (new)                                             | `"@idcr/ui": patch`, `"@idcr/admin": patch`, `"@idcr/web": patch` — "Fix Escape in a select or menu inside a dialog closing the dialog and leaving the page unclickable: the Radix overlays in `@idcr/ui` now share one dismissable layer."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | —                                                                                                                                                                                                                                                                                                                                                                                                         |

Existing suites that must stay green and that exercise the upgraded code: `inert-outside.radix.test.tsx`,
`inert-outside.test.tsx`, `components/{dialog,select,dropdown-menu,tooltip,toast,confirm-dialog,action-menu,sidebar}/*.test.tsx`,
`apps/admin/src/components/content/verse-picker.test.tsx`, the admin/web `design-tokens.test.ts`
dependency assertions, and the whole design-system Playwright suite (screenshots, axe,
popup-lifecycle). Any screenshot diff other than the dialog-open state is investigated, not
blindly regenerated (see Assumptions 5).

## Assumptions

1. **Upgrade, not override.** The owner prefers the upgrade; the registry shows the five current
   versions share one dismissable-layer with no breaking change in their changelogs. Source: owner
   phase-0 decision; `pnpm view` and `radix-ui/primitives` CHANGELOGs, 2026-12-12. If `pnpm install`
   still leaves a second copy (for example another dependency pins an old one), the fallback is a
   root `pnpm.overrides` entry for `@radix-ui/react-dismissable-layer` (and focus-scope), recorded in
   the PR.
2. **Exact versions to target**: react-dialog 1.3.4, react-dropdown-menu 2.2.4, react-toast 1.3.4;
   select 2.4.4 and tooltip 1.4.4 unchanged. Release candidates (`-rc`) are never used. If a newer
   stable appears before implementation, re-run `pnpm view <pkg> dependencies` and take it only if
   all five still share one dismissable-layer.
3. **Focus-scope is checked too.** The ticket names only dismissable-layer; focus-scope keeps the
   same kind of module-level stack (nested focus traps). Asserting it adds no scope (the upgrade
   already makes it true) and guards the sibling failure. Source: lockfile and registry data above.
4. **The drift check is a Vitest test in `packages/ui`**, not a new script or CI job, so it runs in
   `pnpm test` / `test:local` and CI with no new wiring. Source: the ticket's "for example a small
   test reading pnpm-lock.yaml"; the `design-tokens.test.ts` fs-test pattern and the owner-brief
   lesson to mark fs tests `// @vitest-environment node`.
5. **The catalog dialog gains one Select so CI proves the fix in a real browser on the web app.**
   Only the dialog-open screenshot baselines are regenerated, inside the official Playwright Docker
   image (ICR-251 standing answer). If any other baseline differs after the upgrade (popper offsets,
   toast viewport), the implementer checks it is a harmless rendering shift from the upgrade, names
   each regenerated file and the reason in the PR, and otherwise treats it as a regression.
6. **Admin acceptance uses the real path read-only**: opening the sermon editor, "Agregar cita",
   "Crear cita nueva" and the book Select writes nothing; QA never saves the verse. Source: the AC's
   own steps; `yoke.config.json` `qa` preview policy.
7. **The change touches a sensitive path**: `pnpm-lock.yaml` is in `yoke.config.json`
   `risk.sensitivePaths` (`packages/ui/package.json` is not); the risk tier stays as the runner set
   it and is not lowered.

## Documents to update

- `docs/architecture/design-system.md` — in the "Radix packages & `peerDependencies` installed in
  `packages/ui`" bullet: all overlays must resolve to one `@radix-ui/react-dismissable-layer` (and one
  focus-scope); why (separate layer stacks break nested Escape and pointer-events); how to upgrade
  (bump the overlays together, check `pnpm view <pkg> dependencies`); and that
  `packages/ui/src/radix-layers.lockfile.test.ts` enforces it. In the design-system check section,
  extend the popup-lifecycle bullet with the Select-inside-Dialog case.
- `packages/ui/src/inert-outside.ts` — header comment (see table).
- `packages/ui/CHANGELOG.md`, `apps/*/CHANGELOG.md` — via the changeset, generated at release.

## Production steps

### At release time

None.

### Not at release time

None.
