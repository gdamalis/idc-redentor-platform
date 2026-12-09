# ICR-240 plan: tokens foundation, `@source` wiring and dark-mode contrast fixes

Spec: [`ICR-240-tokens-foundation-source-wiring-dark.md`](./ICR-240-tokens-foundation-source-wiring-dark.md).
Run everything from the worktree root. Commit trailers follow the project's rules.

## 1. Red tests first

- **Files:**
  - `packages/ui/src/tokens.test.ts` (new);
  - `packages/ui/package.json` and `pnpm-lock.yaml` (add the devDependency `@types/node ^24.10.0`);
  - `apps/admin/src/design-tokens.test.ts` (new);
  - `apps/web/src/design-tokens.test.ts` (new);
  - `apps/admin/src/components/content/primitives.test.tsx` (new class assertions).
- **Verify:**
  - Run `pnpm --filter @idcr/ui test`, `pnpm --filter @idcr/admin test -- design-tokens primitives`
    and `pnpm --filter @idcr/web test -- design-tokens`. The new assertions fail, for the reasons the
    spec lists.
  - Run `pnpm --filter @idcr/ui type-check`. It passes.
- **Commit:** `test(ICR-240): red tests for tokens, @source and semantic colour usage`

## 2. Complete `tokens.css`

- **File:** `packages/ui/src/tokens.css`. Add or change these, as specified in spec AC1:
  - the 7 derived tokens;
  - the 12 feedback tokens and their `@theme inline` mappings;
  - the `.dark` `--chart-1..5` block and the light `--chart-1/-4/-5` darkening;
  - dark `--destructive-text` at `68%`;
  - the v3 → v4 renames, with `--text-3xl: 1.875rem` and `--text-4xl: 2.25rem` (Reading B; this is
    the only place a ruling for Reading A would change).
- **Verify:**
  - `pnpm --filter @idcr/ui test` is green.
  - Grep: `rg -- '--(letter-spacing|font-size|line-height)-' packages/ui/src/tokens.css` finds
    nothing.
- **Commit:** `feat(ICR-240): complete @idcr/ui tokens (derived, feedback, dark charts, v4 namespaces)`

## 3. Wire `@source` in both apps

- **Files:** `apps/web/src/app/globals.css` and `apps/admin/src/app/globals.css`.
- **Verify:**
  - `diff` shows the two files are identical.
  - `pnpm --filter @idcr/web test -- design-tokens` is green.
  - `pnpm build:local` is green.
  - The compiled admin CSS under `.next/static/css` contains `.text-info-fg` once checkpoint 4 lands.
    This check runs again at checkpoint 7.
- **Commit:** `feat(ICR-240): scan @idcr/ui with Tailwind v4 @source in web and admin`

## 4. Repoint the admin consumers

- **Files:**
  - `apps/admin/src/components/ui/notice.tsx` and
    `apps/admin/src/components/content/status-chip.tsx`;
  - the 25 `text-destructive` lines listed in the spec.
- **Verify:**
  - `rg -nP '(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])' apps/admin/src apps/web/src` finds
    nothing.
  - `rg -n '(blue|amber|emerald|purple)-[0-9]{2,3}' apps/admin/src/components/ui/notice.tsx apps/admin/src/components/content/status-chip.tsx`
    finds nothing.
  - `pnpm --filter @idcr/admin test` is green.
- **Commit:** `fix(ICR-240): use destructive-text and semantic feedback tokens in admin`

## 5. Bring the artifact stylesheet and gate into sync

- **Files:** in `tasks/specs/design-system/`:
  - `styles.css`: mirror the tokens and update the header comment;
  - `foundations/foundations.html`: add the 12 feedback swatches in both sections, and update the
    chart, `--destructive-text`, gold and status swatches;
  - `verify-artifacts.mjs`: the new `CONTRAST_PAIRS` entries and `checkTokensCssParity`.
- **Verify:**
  - `cd tasks/specs/design-system && node verify-artifacts.mjs` prints `PASS`.
  - Drift check: change one value in `styles.css` locally. The parity check fails. Revert the
    change.
- **Commit:** `chore(ICR-240): mirror new tokens in design-system artifacts and contrast gate`

## 6. Documents, lessons and changeset (before the first gate)

- **Files:**
  - `docs/architecture/design-system.md`: §2, §3, §3a, §3c, the new §3d, §6, §7 and §8, as the spec
    lists.
  - `docs/architecture/monorepo-packages.md` §8.
  - `docs/architecture/code-patterns-and-conventions.md` §3.3.
  - `tasks/lessons.md`. Create it if it is missing and add one lesson: "Before claiming a token has
    zero consumers, grep for the Tailwind utility (`text-3xl`), not only the CSS variable."
    `design-system.md` §7 got this wrong.
  - `.changeset/icr-240-tokens-foundation.md`, with `"@idcr/ui": patch` and `"@idcr/admin": minor`.
- **Verify:**
  - `pnpm format:check` (or prettier on the touched docs) is clean.
  - Doc ratios match the gate's output.
- **Commit:** `docs(ICR-240): document shipped tokens, @source and contrast fixes`

## 7. Full verification stack and browser check

- **Verify:**
  - `pnpm type-check`, `pnpm lint`, `pnpm test:local` and `pnpm build:local` are all green.
  - `node tasks/specs/design-system/verify-artifacts.mjs` prints `PASS`.
  - Local smoke: run `pnpm --filter @idcr/admin dev`, toggle light and dark, and check:
    - a `Field` error;
    - each `Notice` variant;
    - the `StatusChip` and chips on a content list;
    - destructive `ActionMenu` items, at rest and focused;
    - a ghost "Remove" button, hovered.
  - In `apps/web`, the heading sizes are unchanged against `main` (Reading B).
  - The end-to-end acceptance (spec AC5) runs in the QA stage on `previewAdmin` and `preview`.
- **Commit:** no commit, unless fixes are needed: `fix(ICR-240): <what>`.
