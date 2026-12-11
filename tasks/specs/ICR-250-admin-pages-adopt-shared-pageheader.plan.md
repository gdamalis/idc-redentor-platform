# ICR-250 Implementation Plan

Spec: `tasks/specs/ICR-250-admin-pages-adopt-shared-pageheader.md`. Primitives first, then page
migrations (owner answer 7), then the guard sweep, docs, e2e and the gates. Each checkpoint is test
first: write or extend the test, watch it fail, then change the code. Scoped runs:
`pnpm --filter @idcr/ui exec vitest run <path>` and `pnpm --filter @idcr/admin exec vitest run <path>`
(never watch mode).

## Checkpoint 1: PageHeader, EmptyState, Skeleton in `@idcr/ui` (AC 1)

**Files:** `packages/ui/src/components/{page-header,empty-state,skeleton}/{Name.tsx,Name.test.tsx,index.ts}`,
`packages/ui/src/index.ts`, `packages/ui/src/index.test.ts`.

**Steps:** tests per spec "Test content"; add the three names to a new `ICR-250` `it.each` in
`index.test.ts`; implement server-safe components (no `"use client"`) on `Typography` and `cn`.

**Verify:** `pnpm --filter @idcr/ui exec vitest run src/components/page-header src/components/empty-state src/components/skeleton src/index.test.ts`
red before, green after; `pnpm --filter @idcr/ui type-check`; ui `design-tokens.test.ts` green.

**Commit:** `feat(ICR-250): add PageHeader, EmptyState and Skeleton to @idcr/ui`

## Checkpoint 2: Tooltip, Toaster labels, Pagination linkComponent (AC 1)

**Files:** `packages/ui/src/components/tooltip/*` (`"use client"`, exports `Tooltip`,
`TOOLTIP_CONTENT_CLASSES`), `sidebar/SidebarTooltip.tsx` (import the constant),
`toast/Toaster.tsx` + `toast/Toast.test.tsx`, `pagination/Pagination.tsx` + its test,
`src/index.ts`, `src/index.test.ts`, `.changeset/icr-250-admin-shared-ui.md`
(`"@idcr/ui": minor`, `"@idcr/admin": minor`, `"@idcr/web": patch`).

**Steps:** Tooltip test with `@testing-library/user-event` hover and keyboard focus (`role="tooltip"`
appears, classes, trigger keeps Button's pointer-aware classes); Toaster test for the close button's
accessible name and the region label; Pagination test with a stub `linkComponent` receiving `href`
and `aria-current`. Implement. The existing Sidebar and Pagination tests stay green unchanged.

**Verify:** `pnpm --filter @idcr/ui exec vitest run` all green; `pnpm --filter @idcr/web type-check`
(web still compiles with `<Toaster />`).

**Commit:** `feat(ICR-250): add Tooltip and label props for Toaster and Pagination links`

## Checkpoint 3: admin toaster, toast hook, skeletons and messages (AC 3, 4)

**Files:** `apps/admin/src/app/[locale]/layout.tsx`, `src/components/feedback/use-toasting-action.ts`

- `.test.tsx`, `src/components/shell/page-skeletons.tsx` + `.test.tsx`, the 28 `loading.tsx` files
  (spec reading 4), `messages/{es-AR,en-US}.json`, `messages/content/{shell,media}.{es-AR,en-US}.json`
  (all new keys from the spec at once), `src/design-tokens.test.ts` (the `<Toaster`,
  `REQUIRED_LOADING` and no-loading-on-auth cases).

**Steps:** tests first (hook, skeletons, the three guard cases fail); mount the Toaster with
`getTranslations("common")` labels; write the hook (await the action, `toast()` by outcome, skip
`inlineReasons`, return the result); write the skeletons and the loading files.

**Verify:** `pnpm --filter @idcr/admin exec vitest run src/components/feedback src/components/shell/page-skeletons.test.tsx src/design-tokens.test.ts src/i18n/messages.test.ts`;
`pnpm --filter @idcr/admin build` (every `loading.tsx` compiles as a route segment).

**Commit:** `feat(ICR-250): mount the admin toaster and add route loading skeletons`

## Checkpoint 4: page titles through PageHeader (AC 2)

**Files:** the 14 sites in spec reading 2; `src/design-tokens.test.ts` (no `<h1` case); tests that
assert on headings (`entry-editor.test.tsx`, `sidebar`/`topbar` tests if affected).

**Steps:** add the guard (fails on 14 files); migrate each site. Entry editor: keep the sticky wrapper,
pass back link + separator as `breadcrumb`, chips as `titleAddon`, meta row as `description`, buttons as
`actions`, `size="compact"`. Auth, no-access, 403, 404: `align="center"`. 404 link becomes
`<Button asChild><Link …/></Button>` here too.

**Verify:** the guard green; `pnpm --filter @idcr/admin exec vitest run` green; `pnpm --filter @idcr/admin type-check`.

**Commit:** `feat(ICR-250): render every admin page title through PageHeader`

## Checkpoint 5: empty states (AC 3)

**Files:** `content-list-view.tsx`, `authors-list-view.tsx`, `media-library-view.tsx` (grid + used-in),
`content/page.tsx`, `picker-dialog.tsx`, `sortable-list.tsx`, `contact-form-editor.tsx`;
`primitives.test.tsx`, `media.test.tsx` (empty-state assertions: `[data-slot="empty-state"]` with the message).

**Verify:** the scoped tests red then green; `grep -rn "length === 0 ?" apps/admin/src --include=*.tsx`
shows only `EmptyState` branches.

**Commit:** `feat(ICR-250): use EmptyState for every empty admin list`

## Checkpoint 6: transient feedback becomes toasts (AC 3)

**Files:** `sign-out-button.tsx`, `roles/role-list.tsx`, `roles/permission-matrix.tsx`,
`users/user-table.tsx`, `users/invite-dialog.tsx`, `content/entry-editor.tsx`,
`media/media-library-view.tsx`, `(auth)/login/login-form.tsx`; tests: `sign-out-button.test.tsx`,
`invite-dialog.test.tsx`, `permission-matrix.test.tsx`, `entry-editor.test.tsx`, `media.test.tsx`,
new `users/user-table.test.tsx`, new `roles/role-list.test.tsx`; `src/design-tokens.test.ts`
(`role="alert"` allowlist case).

**Steps:** update tests to render `<Toaster />` beside the component and expect toast text, and an
inline `Notice` only where the spec keeps one (login error, invite field errors, create-role and
invite `invalid`, media name/alt checks, publish revalidate-failed with Retry); dismiss toasts between
tests. Migrate each site with `useToastingAction` (form actions) or a direct `toast()` (entry editor,
media library, sign-out). Remove the now-unused `statusFeedback` branches except revalidate-failed.

**Verify:** scoped tests red then green; the `role="alert"` guard green; full admin vitest green.

**Commit:** `feat(ICR-250): show admin save, delete, invite and role feedback as toasts`

## Checkpoint 7: palette, Spinner, SegmentedToggle, Pagination, Select, Tooltip (AC 5)

**Files:** `sermon-pdf-status-card.tsx`, `seo-entry-editor.tsx`, `media-upload-panel.tsx`,
`user-table.tsx` (status `Badge`), `verse-picker.tsx`, `media-picker.tsx`, `media-library-view.tsx`
(kind filter, pager), `content-list-view.tsx`, `authors-list-view.tsx` (pagers),
`rich-text/toolbar.tsx` (Select + Tooltip), `sortable-list.tsx`, `media-field.tsx`,
`author-picker-field.tsx`, `platform-user-field.tsx`, `sermon-pickers.tsx` (Tooltip);
`src/design-tokens.test.ts` (whole-tree palette with `BRAND_MARK_EXCEPTIONS = []`, no `Loader2`;
remove the old two-file `it.each`); `verse-picker.test.tsx`, `media.test.tsx`, `rich-text.test.tsx`,
`primitives.test.tsx`.

**Steps:** guards and component tests first (radiogroup in the pickers and media filter, pagination
`nav` with page links, toolbar style `Select`, tooltip text on hover of Bold and of a sortable-list
move button); then the replacements. Remove `title=` where `Tooltip` now wraps the button.

**Verify:** `grep -rnE '(amber|emerald|gray|white|black)-?[0-9]*' apps/admin/src --include=*.tsx | grep -E '(text|bg|border)-'`
empty; the guards and scoped tests green.

**Commit:** `feat(ICR-250): replace raw palette and hand-rolled controls in admin with @idcr/ui`

## Checkpoint 8: documents (before the first gate)

**Files:** `docs/architecture/design-system.md` (§4 diagram + count 30, current-reality paragraph,
brand-mark exception, toast-vs-inline rule, §8 title-size and pager deviations),
`docs/architecture/monorepo-packages.md` (primitive and `"use client"` lists), root `CLAUDE.md`
(`@idcr/ui` list). Lessons file: add an entry only if the run produces a lesson.

**Verify:** `pnpm exec prettier --check` on the three docs.

**Commit:** `docs(ICR-250): document the four admin shared primitives and the toast rule`

## Checkpoint 9: end-to-end smoke

**Files:** `apps/admin/e2e/admin/shared-ui.smoke.spec.ts` (spec "Tests", anonymous login pages).

**Verify:** `BASE_URL=http://localhost:3001 pnpm --filter @idcr/admin exec playwright test e2e/admin/shared-ui.smoke.spec.ts`
against a local `pnpm --filter @idcr/admin build && PORT=3001 pnpm --filter @idcr/admin start`
(and later the preview).

**Commit:** `test(ICR-250): smoke-check the shared page header and toast region on admin sign-in`

## Gates

`pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local` (AC 7), then heavy browser QA
on the admin preview per spec reading 6 (light + dark, desktop + 375px, standing staging QA account,
non-destructive toast triggers only), plus a website preview smoke (toasts and pagination unchanged).
