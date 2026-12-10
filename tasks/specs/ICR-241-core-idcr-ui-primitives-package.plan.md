# ICR-241 plan: core `@idcr/ui` primitives package setup & app migration

Follows [ICR-241-core-idcr-ui-primitives-package.md](./ICR-241-core-idcr-ui-primitives-package.md). Every checkpoint runs inside the `ICR-241` worktree and keeps commits small, green, and conventional (`<= 100` char headers).

## 1. Prepare `packages/ui` tooling, dependencies, and red tests

- **Files touched:**
  - `packages/ui/package.json`
  - `packages/ui/eslint.config.mjs`
  - `packages/ui/vitest.config.ts`
  - `packages/ui/vitest.setup.ts`
  - `pnpm-lock.yaml` (via `pnpm install`)
  - Red test files:
    - `packages/ui/src/design-tokens.test.ts`
    - `packages/ui/src/components/button/Button.test.tsx`
    - `packages/ui/src/components/input/Input.test.tsx`
    - `packages/ui/src/components/textarea/Textarea.test.tsx`
    - `packages/ui/src/components/label/Label.test.tsx`
    - `packages/ui/src/components/checkbox/Checkbox.test.tsx`
    - `packages/ui/src/components/select/Select.test.tsx`
    - `packages/ui/src/components/field/Field.test.tsx`
    - `packages/ui/src/components/dialog/Dialog.test.tsx`
    - `packages/ui/src/components/confirm-dialog/ConfirmDialog.test.tsx`
    - `packages/ui/src/components/dropdown-menu/DropdownMenu.test.tsx`
    - `packages/ui/src/components/action-menu/ActionMenu.test.tsx`
    - `packages/ui/src/components/card/Card.test.tsx`
    - `packages/ui/src/components/table/Table.test.tsx`
    - `packages/ui/src/components/notice/Notice.test.tsx`
- **Verification:**
  - `pnpm install` succeeds and updates `pnpm-lock.yaml`.
  - `pnpm --filter @idcr/ui test` runs `cn.test.ts` and `tokens.test.ts` green while every new component test and `design-tokens.test.ts` fails red (proving tests fail on the unimplemented code).
- **Commit:** `test(ICR-241): configure @idcr/ui React/Radix setup and add red primitive tests`

## 2. Implement Form & Input primitives in `@idcr/ui`

- **Files touched:**
  - `packages/ui/src/components/button/{Button.tsx,index.ts}`
  - `packages/ui/src/components/input/{Input.tsx,index.ts}`
  - `packages/ui/src/components/textarea/{Textarea.tsx,index.ts}`
  - `packages/ui/src/components/label/{Label.tsx,index.ts}`
  - `packages/ui/src/components/checkbox/{Checkbox.tsx,index.ts}`
  - `packages/ui/src/components/select/{Select.tsx,index.ts}`
  - `packages/ui/src/components/field/{Field.tsx,index.ts}`
  - `packages/ui/src/index.ts` (export the 7 form & input primitives)
- **Verification:**
  - `pnpm --filter @idcr/ui test -- src/components/button src/components/input src/components/textarea src/components/label src/components/checkbox src/components/select src/components/field` passes.
  - `pnpm --filter @idcr/ui type-check` and `pnpm --filter @idcr/ui lint` pass for touched files.
- **Commit:** `feat(ICR-241): add form and input primitives to @idcr/ui`

## 3. Implement Overlays, Surfaces & Data primitives in `@idcr/ui`

- **Files touched:**
  - `packages/ui/src/components/dialog/{Dialog.tsx,index.ts}`
  - `packages/ui/src/components/confirm-dialog/{ConfirmDialog.tsx,index.ts}`
  - `packages/ui/src/components/dropdown-menu/{DropdownMenu.tsx,index.ts}`
  - `packages/ui/src/components/action-menu/{ActionMenu.tsx,index.ts}`
  - `packages/ui/src/components/card/{Card.tsx,index.ts}`
  - `packages/ui/src/components/table/{Table.tsx,index.ts}`
  - `packages/ui/src/components/notice/{Notice.tsx,index.ts}`
  - `packages/ui/src/index.ts` (export all 14 primitives + subcomponents + types)
- **Verification:**
  - `pnpm --filter @idcr/ui test` passes 100% (all 14 component suites + `cn.test.ts` + `tokens.test.ts` + `design-tokens.test.ts`).
  - `pnpm --filter @idcr/ui type-check` and `pnpm --filter @idcr/ui lint` pass with zero errors/warnings.
- **Commit:** `feat(ICR-241): add overlay, action, surface, and data primitives to @idcr/ui`

## 4. Migrate `apps/admin` to `@idcr/ui`, fix small hit targets, and remove duplicates

- **Files touched:**
  - Repoint all ~148 `@src/components/ui/*` imports across `apps/admin/src/**` to `@idcr/ui`.
  - Migrate the 7 `Select` callers (`content-list-view.tsx`, `site-page-select.tsx`, `post-editor.tsx`, `footer-editor.tsx`, `belief-collection-editor.tsx`, `verse-editor.tsx`, `verse-picker.tsx`) to Radix `Select` compound components with `"__all__"` / `"__none__"` sentinels where empty values existed.
  - Migrate the 5 `Checkbox` callers (`post-editor.tsx`, `topic-editor.tsx`, `sermon-editor.tsx`, `media-library-view.tsx`, `media-upload-panel.tsx`) to Radix `onCheckedChange`.
  - Remove `h-6`/`h-7`/`size-7` interactive overrides in `locale-switcher.tsx`, `localized-field.tsx`, `slug-field.tsx`, `platform-user-field.tsx`, `rich-text-editor.tsx`, `sermon-pickers.tsx`, `sermon-scripture-field.tsx`, `sermon-embedded-media-node-view.tsx`; migrate `theme-toggle.tsx` to `@idcr/ui` `Button`.
  - Delete `apps/admin/src/components/ui/` (all 11 primitives + `dialog.test.tsx` + `input.test.tsx`).
  - Update `apps/admin/vitest.setup.ts`, `apps/admin/src/design-tokens.test.ts`, `post-editor.test.tsx`, `site-primitives.test.tsx`, and `globals-editors.test.tsx`.
  - Remove `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-slot`, and `class-variance-authority` from `apps/admin/package.json`.
- **Verification:**
  - `pnpm install` refreshes `pnpm-lock.yaml`.
  - `pnpm --filter @idcr/admin type-check && pnpm --filter @idcr/admin lint && pnpm --filter @idcr/admin test` all pass.
  - `grep -rn "components/ui" apps/admin/src` returns zero matches.
- **Commit:** `refactor(ICR-241): migrate apps/admin primitives to @idcr/ui and fix touch targets`

## 5. Migrate `apps/web` duplicated primitives to `@idcr/ui` and remove duplicates

- **Files touched:**
  - Repoint imports to `@idcr/ui` in `apps/web/src/components/ui/form.tsx` (also drop `@radix-ui/react-label` type import), `BlogPostCard.tsx`, `OurMissionCta.tsx`, `SermonCard.tsx`, `formFields.tsx`, `ContactForm.tsx`, `Navbar.tsx`, and `ConsentBanner.tsx`.
  - Delete `apps/web/src/components/ui/button/`, `input.tsx`, `textarea.tsx`, `label.tsx`, and `card.tsx`.
  - Remove `@radix-ui/react-label` from `apps/web/package.json` and update `pnpm-lock.yaml`.
- **Verification:**
  - `pnpm install` refreshes `pnpm-lock.yaml`.
  - `pnpm --filter @idcr/web type-check && pnpm --filter @idcr/web lint && pnpm --filter @idcr/web test` all pass.
  - `grep -rnE "components/ui/(button|input|textarea|label|card)" apps/web/src` returns zero matches.
- **Commit:** `refactor(ICR-241): migrate apps/web duplicated primitives to @idcr/ui`

## 6. Documentation, lessons, and Changesets (before the first gate)

- **Files touched:**
  - `docs/architecture/design-system.md`
  - `docs/architecture/monorepo-packages.md`
  - `CLAUDE.md`
  - `.changeset/icr-241-core-idcr-ui-primitives.md` (`"@idcr/ui": minor`)
  - Record any durable implementation lessons (note `tasks/lessons.md` is gitignored; any reusable lesson is recorded via the runner's `brief-add` flow rather than committed).
- **Verification:**
  - `pnpm format:check` (or Prettier check on edited docs/changeset).
  - Verify `docs/architecture/design-system.md`, `docs/architecture/monorepo-packages.md`, and `CLAUDE.md` accurately reflect the 14 exported `@idcr/ui` primitives, pointer-aware hit targets, and removed app-local duplicates.
- **Commit:** `docs(ICR-241): update design system, monorepo docs, and add changeset`

## 7. Full verification stack and browser QA readiness

- **Files touched:** none (verification checkpoint; any fixes land before proceeding).
- **Verification:**
  - Run full workspace gates from repo root:
    - `pnpm type-check`
    - `pnpm lint`
    - `pnpm test:local`
    - `pnpm build:local`
  - Verify zero remaining imports of removed paths and clean `git status`.
  - Browser / E2E acceptance QA (AC4) runs in the acceptance stage against live `previewAdmin` (`login`, `/users`, `/roles`, `/content` editors + dialogs + action menus + Radix selects + checkboxes) and `preview` (`home`, contact form, blog/sermon cards & buttons) in light + dark modes across desktop (`>= md`) and mobile (`375px`, verifying `>=44×44px` hit targets with zero overlap and Tailwind `@source` class compilation).
- **Commit:** _(no commit if clean; fixup commit only if verification uncovers an issue)_
