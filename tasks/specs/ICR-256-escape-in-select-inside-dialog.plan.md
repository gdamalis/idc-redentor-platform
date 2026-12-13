# ICR-256 — plan

Spec: [`ICR-256-escape-in-select-inside-dialog.md`](./ICR-256-escape-in-select-inside-dialog.md).
Work in `.claude/worktrees/ICR-256` on `fix/ICR-256-escape-in-a-select-inside`. Run `pnpm install`
once in the worktree before checkpoint 1. Single-run test commands only (never watch mode).

## Checkpoint 1 — Red: regression tests against the current lockfile

- Files: `packages/ui/src/radix-layers.lockfile.test.ts` (new), `packages/ui/src/nested-overlays.radix.test.tsx` (new).
- Steps:
  1. Write both tests as the spec's table describes (lockfile v9 line parse, five overlays, single
     dismissable-layer and focus-scope; Dialog + Select and Dialog + DropdownMenu with real Radix).
  2. `pnpm --filter @idcr/ui test -- radix-layers nested-overlays` on the **unchanged** lockfile.
     Expect the lockfile test to fail listing 1.1.11 / 1.1.19 / 1.2.1 / 1.2.4. Record whether the
     jsdom nested test fails (expected: dialog closes on the first Escape). Paste both outputs into
     the PR's red-proof section.
- Verify: failures are for the stated reasons, not import or parse errors.
- Commit: `test(ICR-256): guard single Radix dismissable layer and nested Escape`

## Checkpoint 2 — Upgrade the Radix overlays together

- Files: `packages/ui/package.json`, `pnpm-lock.yaml`.
- Steps:
  1. Re-check the registry: `pnpm view @radix-ui/react-{dialog,dropdown-menu,menu,select,tooltip,toast}
dist-tags` and `pnpm view <pkg>@<ver> dependencies` — confirm all five pin one
     dismissable-layer (1.2.4 as of 2026-12-12). No `-rc` versions.
  2. Set `@radix-ui/react-dialog` `^1.3.4`, `@radix-ui/react-dropdown-menu` `^2.2.4`,
     `@radix-ui/react-toast` `^1.3.4` in `packages/ui/package.json`; `pnpm install`.
  3. `grep -c "'@radix-ui/react-dismissable-layer@" pnpm-lock.yaml` → one `packages:` and one
     `snapshots:` entry. If a second copy survives, apply the spec's override fallback and note it.
- Verify: `pnpm --filter @idcr/ui test` (all of `@idcr/ui`, including the two new tests,
  `inert-outside*.test.tsx` and every overlay component test) green; `pnpm --filter @idcr/ui
type-check` green (dialog 1.3.0 widened optional prop types).
- Commit: `fix(ICR-256): upgrade Radix overlays to share one dismissable layer`

## Checkpoint 3 — Real-browser proof on the catalog (end-to-end)

- Files: `apps/web/src/app/design-system/_catalog/sections/overlays.tsx`,
  `apps/web/e2e/design-system/popup-lifecycle.spec.ts`, dialog-open baselines under
  `apps/web/e2e/design-system/__screenshots__/`.
- Steps:
  1. Add a labelled `Select` (`data-catalog-open="dialog-select"`) inside the catalog's
     "Edit profile" dialog.
  2. Add the "Select inside a Dialog closes on its own" Playwright test (spec table).
  3. Optional red check: stash checkpoint 2's lockfile, run the new e2e, expect failure; restore.
  4. `pnpm design-system:update` (Docker) to regenerate; `git status` must show only the
     dialog-open baselines changed. Any other changed baseline: open the diff, keep it only if it is
     an explained, harmless rendering shift from the upgrade, and list it in the PR.
  5. `pnpm design-system:check` green (screenshots, axe with the Select inside the dialog,
     popup lifecycle incl. the new test, production guard).
- Commit: `test(ICR-256): prove Escape in a Select inside a Dialog in the browser`

## Checkpoint 4 — Docs, comment, changeset, lesson

- Files: `docs/architecture/design-system.md`, `packages/ui/src/inert-outside.ts` (comment only),
  `.changeset/icr-256-radix-single-layer.md` (new).
- Steps: write the doc updates from the spec's "Documents to update"; fix the `inert-outside.ts`
  header comment; add the changeset (`@idcr/ui`, `@idcr/admin`, `@idcr/web`: patch). Lesson (canon
  rule 15): the prevention is encoded as the lockfile test, so no prose lesson unless the run finds
  something not checkable; if so, write `tasks/lessons/ICR-256.md`, else state "nothing learned
  beyond the encoded check" in the PR.
- Verify: `pnpm format:check` on touched files; links resolve.
- Commit: `docs(ICR-256): document the single Radix dismissable layer rule`

## Checkpoint 5 — Verification stack (gate)

- Run at the root: `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local`
  (includes `verify:trace` and `design-system:check`). All green; paste the tail of each.
- No commit (fixes found here go back to the owning checkpoint's kind of commit).

## Checkpoint 6 — Acceptance QA on the admin preview (and web)

- Admin preview, signed in with the standing QA account, read-only: sermon editor → "Agregar cita"
  → "Crear cita nueva" → open the book Select → Escape: listbox closed, dialog open (screenshot).
  Escape again: dialog closed; `getComputedStyle(document.body).pointerEvents` is not `none`
  (evaluate in page) and clicking a nav link works without reload (screenshot). Never save.
- Web preview: the catalog's dialog-with-select path, same two observations (covers "on both apps").
- Repeat AC1/AC2 on staging admin after merge (post-merge QA, `packages` → both envs).
