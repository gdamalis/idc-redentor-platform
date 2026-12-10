# ICR-242 plan: complete `@idcr/ui` primitive catalog & `apps/admin` adoption

Follows [ICR-242-complete-idcr-ui-primitive-catalog.md](./ICR-242-complete-idcr-ui-primitive-catalog.md). Every checkpoint runs inside the `ICR-242` worktree and keeps commits small, green, and conventional (`<= 100` char headers).

## 1. Install Radix dependencies and add red unit & invariant tests

- **Files touched:**
  - `packages/ui/package.json` (add `@radix-ui/react-avatar@^1.3.4`, `@radix-ui/react-tabs@^1.2.4`, `@radix-ui/react-toggle-group@^1.2.4`)
  - `pnpm-lock.yaml` (via `pnpm install`)
  - Red test files:
    - `packages/ui/src/components/badge/Badge.test.tsx`
    - `packages/ui/src/components/avatar/Avatar.test.tsx`
    - `packages/ui/src/components/tabs/Tabs.test.tsx`
    - `packages/ui/src/components/pagination/Pagination.test.tsx`
    - `packages/ui/src/components/segmented-toggle/SegmentedToggle.test.tsx`
    - `packages/ui/src/components/sidebar/Sidebar.test.tsx`
  - Updated invariant tests:
    - `packages/ui/src/tokens.test.ts` (add WCAG AA contrast pairs for `gold` badge, `neutral` badge, `destructive` solid badge, `Avatar` fallback, `Sidebar` active item, and `Sidebar` tagline)
    - `packages/ui/src/design-tokens.test.ts` (raise component directory floor to 20, guard `Badge.tsx` against raw feedback palette classes, assert RSC-safe barrel & `Badge`/`Pagination`/`Sidebar` have no `"use client"`)
- **Verification:**
  - `pnpm install` succeeds and updates `pnpm-lock.yaml`.
  - `pnpm --filter @idcr/ui test -- src/tokens.test.ts` passes (proving all contrast pairs pass on `tokens.css`).
  - `pnpm --filter @idcr/ui test` fails red on the 6 new primitive suites and updated `design-tokens.test.ts` (proving tests fail on the unimplemented code).
- **Commit:** `test(ICR-242): add Radix primitive deps and red tests for remaining @idcr/ui catalog`

## 2. Implement `Badge`, `Avatar`, and `Tabs` in `@idcr/ui`

- **Files touched:**
  - `packages/ui/src/components/badge/{Badge.tsx,index.ts}`
  - `packages/ui/src/components/avatar/{Avatar.tsx,index.ts}`
  - `packages/ui/src/components/tabs/{Tabs.tsx,index.ts}`
  - `packages/ui/src/index.ts` (export `Badge`, `Avatar`, `Tabs` + subcomponents & types; zero `"use client"` on barrel)
- **Verification:**
  - `pnpm --filter @idcr/ui test -- src/components/badge src/components/avatar src/components/tabs` passes 100%.
  - `pnpm --filter @idcr/ui type-check` and `pnpm --filter @idcr/ui lint` pass for touched files.
- **Commit:** `feat(ICR-242): add Badge, Avatar, and Tabs primitives to @idcr/ui`

## 3. Implement `Pagination`, `SegmentedToggle`, and `Sidebar` in `@idcr/ui`

- **Files touched:**
  - `packages/ui/src/components/pagination/{Pagination.tsx,index.ts}`
  - `packages/ui/src/components/segmented-toggle/{SegmentedToggle.tsx,index.ts}`
  - `packages/ui/src/components/sidebar/{Sidebar.tsx,SidebarTooltip.tsx,index.ts}`
  - `packages/ui/src/index.ts` (export `Pagination`, `SegmentedToggle`, `Sidebar` + tooltip rail & types)
- **Verification:**
  - `pnpm --filter @idcr/ui test` passes 100% (all 20 component suites + `cn.test.ts` + `tokens.test.ts` + `design-tokens.test.ts`).
  - `pnpm --filter @idcr/ui type-check` and `pnpm --filter @idcr/ui lint` pass with zero errors or warnings.
- **Commit:** `feat(ICR-242): add Pagination, SegmentedToggle, and Sidebar primitives to @idcr/ui`

## 4. Adopt `Badge`, `Avatar`, `Tabs`, and `Sidebar` across `apps/admin`

- **Files touched:**
  - `apps/admin/src/components/content/status-chip.tsx` (compose `@idcr/ui` `Badge`)
  - `apps/admin/src/components/content/site/fixed-identity-meta.tsx` (compose `@idcr/ui` `Badge` for `appearsOn`)
  - `apps/admin/src/components/content/locale-tabs.tsx` (compose `@idcr/ui` `Tabs` + `Badge` for error counts)
  - `apps/admin/src/components/content/editorial/authors-list-view.tsx` (compose `@idcr/ui` `Avatar`)
  - `apps/admin/src/components/content/editorial/author-picker-field.tsx` (compose `@idcr/ui` `Avatar`)
  - `apps/admin/src/components/shell/nav-link.tsx` (forward `...rest` props for `SidebarItem asChild`)
  - `apps/admin/src/components/shell/sidebar.tsx` (compose `@idcr/ui` `Sidebar` primitives; tagline `text-muted-foreground`)
  - `apps/admin/src/components/shell/sidebar.test.tsx` (new RSC test for `apps/admin` `Sidebar`)
  - `apps/admin/src/components/content/editorial/authors-list-view.test.tsx` (stub `globalThis.Image` for Radix `AvatarImage` load, remove `next/image` mock)
  - `apps/admin/src/components/content/primitives.test.tsx` (add keyboard `ArrowRight` + error badge assertions on `LocaleTabs`)
- **Verification:**
  - `pnpm --filter @idcr/admin type-check && pnpm --filter @idcr/admin lint && pnpm --filter @idcr/admin test` all pass.
  - Verify `status-chip.tsx`, `fixed-identity-meta.tsx`, `locale-tabs.tsx`, `authors-list-view.tsx`, `author-picker-field.tsx`, and `shell/sidebar.tsx` import from `@idcr/ui` with zero inline duplicates remaining.
- **Commit:** `refactor(ICR-242): adopt @idcr/ui Badge, Avatar, Tabs, and Sidebar in apps/admin`

## 5. Documentation, lessons, and Changeset (before the first gate)

- **Files touched:**
  - `docs/architecture/design-system.md`
  - `docs/architecture/monorepo-packages.md`
  - `CLAUDE.md`
  - `.changeset/icr-242-complete-idcr-ui-primitive-catalog.md` (`"@idcr/ui": minor`)
  - Note: `tasks/lessons.md` is gitignored; any reusable lesson uncovered during implementation is recorded via the runner's `brief-add` flow rather than committed.
- **Verification:**
  - `pnpm format:check` (or Prettier check on touched docs/changeset).
  - Verify `design-system.md`, `monorepo-packages.md`, and `CLAUDE.md` accurately list all 20 `@idcr/ui` primitives (all 14 ICR-18 system primitives + 6 companion primitives), RSC boundaries, and installed Radix packages.
- **Commit:** `docs(ICR-242): update design system, monorepo docs, and add changeset`

## 6. Full local verification and browser QA readiness

- **Files touched:** none (verification checkpoint; any fixes land before proceeding).
- **Verification:**
  - Run full workspace verification gates from the worktree root:
    - `pnpm type-check`
    - `pnpm lint`
    - `pnpm test:local`
    - `pnpm build:local`
  - Verify clean `git status` and that `packages/ui/src/tokens.css` is unchanged (preserving `verify-artifacts.mjs` parity).
  - Browser / E2E acceptance QA (AC4) runs in the acceptance stage against live `previewAdmin` (light + dark, desktop `>= md` + mobile `375px` — verifying desktop sidebar navigation, CMS list status badges, `/content/authors` author avatars, and entry editor `LocaleTabs` + `FixedIdentityMeta` badges + WCAG AA contrast + `>=44×44px` touch targets) and `preview` (public site non-regression smoke for `packages/**` dual-app QA).
- **Commit:** _(no commit if clean; fixup commit only if verification uncovers an issue)_
