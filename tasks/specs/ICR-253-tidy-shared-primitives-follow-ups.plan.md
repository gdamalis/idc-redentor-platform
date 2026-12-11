# ICR-253 Implementation Plan

Spec: `tasks/specs/ICR-253-tidy-shared-primitives-follow-ups.md`. Two checkpoints, then the
standard gates.

## Checkpoint 1: Spinner fill and media-picker warning tokens, test first (AC 3, 4)

**Files touched**

- `packages/ui/src/components/spinner/Spinner.test.tsx`, `apps/admin/src/design-tokens.test.ts`,
  `apps/admin/src/components/content/media/media.test.tsx` (write first, see them fail)
- `packages/ui/src/components/spinner/Spinner.tsx`
- `apps/admin/src/components/content/media/media-picker.tsx`
- `.changeset/icr-253-tidy-shared-primitives.md` (`"@idcr/ui": patch`, `"@idcr/admin": patch`)

**Steps**

1. Add the three test changes from the spec. Run
   `pnpm --filter @idcr/ui exec vitest run src/components/spinner` and
   `pnpm --filter @idcr/admin exec vitest run src/design-tokens.test.ts src/components/content/media`;
   confirm the new assertions fail (red proof) and the old ones pass.
2. Remove `fill="currentFill"` from the Spinner's second path.
3. Hint span: `text-amber-700 dark:text-amber-300` → `text-warning-fg`. Badge span →
   `<Badge variant="warning" className="rounded px-1.5 text-2xs">`, importing `Badge` from `@idcr/ui`.
4. Add the changeset.

**Verification**

- Same vitest runs green; `grep -nE '(amber|blue|emerald|purple)-[0-9]' media-picker.tsx` is empty.

**Commit:** `chore(ICR-253): drop invalid spinner fill and use warning tokens in media picker`

## Checkpoint 2: Formatting and design-system doc (AC 1, 2)

**Files touched**

- `apps/web/src/components/features/contact-form/formFields.tsx`
- `apps/web/src/components/shared/subscribe-banner/SubscribeBanner.tsx`
- `docs/architecture/design-system.md` (§5)

**Steps**

1. `pnpm exec prettier --write` on the two web files only.
2. Edit §5: inventory sentence ("as of ICR-247's start; several rows since migrated"), the
   parenthetical (Toast, Divider, Typography, Container, SectionHeader, plus Spinner formerly
   `LoadingSpinner`; IconCard app-local), header `Status (after ICR-241, ICR-37 & ICR-247)`.
   Run `pnpm exec prettier --write docs/architecture/design-system.md` (table width).

**Verification**

- `pnpm exec prettier --check` on the two web files and the doc passes; `git diff` of the web files
  shows whitespace/line-break changes only.
- `pnpm type-check`, `pnpm lint`, `pnpm test:local` pass.

**Commit:** `chore(ICR-253): reformat web files and correct design-system migration notes`
