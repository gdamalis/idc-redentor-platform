# ICR-250 Admin pages adopt shared PageHeader, EmptyState, Skeleton, Tooltip and Toast

Ticket: [ICR-250](https://linear.app/divinelab/issue/ICR-250). Feature, QA heavy, apps admin + ui
(`apps/admin/src/app/**` is a sensitive path; `packages/**` is live on both apps). Owner's planning
answers of 2026-12-11 (ticket comment, owner brief pending entry) are binding and quoted as "OA n".
One PR; checkpoints put the primitives first, then the page migrations (OA 7).

## Reading of the acceptance criteria

1. **Four new primitives in `@idcr/ui`.** `PageHeader`, `EmptyState`, `Skeleton` and `Tooltip`, each
   as `<name>/Name.tsx` + `Name.test.tsx` + `index.ts`, exported from the root barrel and listed in
   `packages/ui/src/index.test.ts`. `PageHeader`, `EmptyState` and `Skeleton` stay server-safe (no
   `"use client"`); `Tooltip` is a `"use client"` module on `@radix-ui/react-tooltip`, the primitive
   `SidebarTooltipItem` uses (OA 5). None of the four renders a control of its own: "pointer-aware
   hit targets where interactive" is read as: the controls they host (the `EmptyState` action, the
   `PageHeader` actions, the `Tooltip` trigger) keep `Button`'s `max-md:min-h-11` /
   `pointer-coarse:min-h-11` classes, and the tests pin that. APIs:

   ```ts
   interface PageHeaderProps {
     readonly title: React.ReactNode; // always rendered as the page's one <h1>
     readonly description?: React.ReactNode; // muted line under the title
     readonly actions?: React.ReactNode; // right side on sm+, stacked below on mobile
     readonly breadcrumb?: React.ReactNode; // back link above the title (inline before it when compact)
     readonly titleAddon?: React.ReactNode; // chips on the title's line (entry editor)
     readonly size?: "default" | "compact"; // compact = sticky editor bar title
     readonly align?: "start" | "center"; // center = auth, no-access, 403, 404
     readonly className?: string;
   }
   interface EmptyStateProps {
     readonly icon?: React.ReactNode; // decorative, wrapped aria-hidden
     readonly title?: React.ReactNode;
     readonly titleAs?: "h2" | "h3" | "p"; // default "p" (no extra outline entries in lists)
     readonly description: React.ReactNode;
     readonly action?: React.ReactNode;
     readonly size?: "default" | "sm"; // sm = inside fields, pickers, side panels
     readonly className?: string;
   }
   interface SkeletonProps extends React.ComponentPropsWithoutRef<"div"> {} // aria-hidden by default
   interface TooltipProps {
     readonly content: React.ReactNode;
     readonly side?: "top" | "right" | "bottom" | "left"; // default "top"
     readonly delayDuration?: number; // default 200, as SidebarTooltipProvider
     readonly children: React.ReactElement; // the trigger, via asChild
   }
   ```

   - `PageHeader` renders `<div data-slot="page-header">` (a `div`, so no second banner landmark).
     Title: `Typography component="h1"`, `variant="h3"` (serif bold, 20px mobile / 24px desktop:
     today's admin `text-2xl` on desktop). Compact: `variant="h4"` plus `font-serif truncate`
     (today's editor bar title, 18px serif). Description: `Typography component="p" variant="body2"`
     with `text-muted-foreground`. Default layout `flex flex-col gap-3 sm:flex-row sm:items-start
sm:justify-between`; center: `items-center text-center`, actions centred under the text.
   - `EmptyState` default: `flex flex-col items-center justify-center gap-3 rounded-md border
border-dashed border-border px-6 py-12 text-center`, description `max-w-md text-sm
text-muted-foreground` (the look `content-list-view` has today). `sm`: same shape at `gap-2
px-4 py-6`. `data-slot="empty-state"`.
   - `Skeleton`: `<div data-slot="skeleton" aria-hidden="true" className="animate-pulse rounded-md
bg-muted">`. Under reduce motion the ICR-249 rule in `base.css` stops the pulse (it is not
     `.animate-spin`), so it renders static.
   - `Tooltip`: Provider → Root → `Trigger asChild` → Portal → Content. The content classes move
     into one exported constant `TOOLTIP_CONTENT_CLASSES` (`z-dropdown rounded-md border border-border
bg-popover px-2.5 py-1.5 text-xs font-medium text-popover-foreground shadow-raised`) that
     `SidebarTooltipItem` now imports, so both tooltips stay identical.

   Two existing primitives gain optional props needed by the migration (no change for current callers):
   - `Toaster({ closeLabel?, label? })`: `closeLabel` becomes the close button's `aria-label` (today it
     has no accessible name), `label` the viewport region's `label`. `apps/web` keeps `<Toaster />`.
   - `Pagination({ linkComponent? })`: element used for page links when `getPageHref` is set; default
     `"a"`. Admin passes next-intl's `Link` so paging stays a client navigation with the locale prefix.

2. **Every admin page title renders through `PageHeader`.** Read literally: after the change,
   `apps/admin/src` contains no `<h1` at all (the only `<h1>` comes from `PageHeader`). The 14 sites:
   `(app)/page.tsx` (dashboard), `users/page.tsx` (actions = `InviteDialog`), `roles/page.tsx`,
   `content/page.tsx` (hub), `content-list-view.tsx` and `authors-list-view.tsx` (breadcrumb = back
   link, actions = New button), `media-library-view.tsx` (actions = Upload), `entry-editor.tsx`
   (`size="compact"`, breadcrumb = back link + "/" separator, `titleAddon` = status/protected/review
   chips, description = last-edit/identifier/view-on-site row, actions = the existing button row;
   the sticky wrapper stays around it), `placeholder-page.tsx`, `permission-denied.tsx`
   (`align="center"`), `no-access/page.tsx`, `login-form.tsx`, `reset-form.tsx` (all `align="center"`)
   and `app/not-found.tsx` (`align="center"`). Visible change: titles become one size and weight
   (24px serif bold on desktop; the dashboard drops from 30px, 404 from 36px, the 403 and auth titles
   gain bold).

3. **Empty lists use `EmptyState`; transient feedback uses the shared Toast.**
   - Empty states (all 7 files that hand-roll one): `content-list-view.tsx:199` and
     `authors-list-view.tsx:141` (default size, action = clear-filters or New button as today),
     `media-library-view.tsx:402` (grid, default) and `:762` ("used in", `sm`), `content/page.tsx:132`
     ("to review", `sm`), `picker-dialog.tsx:139` (`sm`), `sortable-list.tsx:62` (`sm`; covers every
     field that passes `emptyMessage`), `contact-form-editor.tsx:394` (`sm`).
   - Toaster: mounted once in `app/[locale]/layout.tsx`, inside `ThemeProvider` and
     `NextIntlClientProvider`, after `{children}`, with `closeLabel={common.close}` and
     `label={common.notifications}`. That layout wraps `(app)`, `(auth)` and `/no-access`, so the
     sign-out failure on `/no-access` also reaches it. The viewport already sits on `z-toast` (100),
     above dialogs (`z-modal`) and popovers (`z-dropdown`).
   - Rule (OA 2): confirmations and failures after a save, delete, invite, role or status change
     become toasts (`variant: "default"` for success, `"destructive"` for failure). Errors the user
     fixes before resubmitting stay inline: field errors, `ErrorSummary`, the login error (moves from
     a hand-written `role="alert"` div to `<Notice variant="error">`), the media details
     name/alt checks, and an RBAC `invalid` refusal in the two forms with typed fields (create role,
     invite) shown as `<Notice variant="error">`.
   - New admin hook `useToastingAction(action, { success?, inlineReasons? })` wraps a
     `useActionState` server action: it awaits the action, calls `toast()` itself (not in an effect,
     so a delete toast still fires when the row unmounts on refresh), and returns the result so the
     caller can still render inline reasons. Message text comes from the existing
     `rbacErrorMessageKey` / `useUsersRbacErrorMessage` mapping.
   - Migrated sites: `sign-out-button.tsx:100` (failure); `role-list.tsx` create (success, failure)
     and delete (success, failure); `permission-matrix.tsx` `RoleColumnForm` (the `saved` text and the
     `:200` alert); `user-table.tsx` role assignment (the `rolesSaved` text and `:158`), status toggle
     (`:187`, plus success) and delete (`:227`, plus success); `invite-dialog.tsx` result line
     (`:143-157`: sent/resent → default toast, delivery failed → destructive toast; the dialog stays
     open as today so a retry is one click) and its `:137` action error; `entry-editor.tsx`
     `statusFeedback` errors from `handleFailure` (forbidden, not-found, operation-not-allowed,
     published-must-unpublish, generic) and successes (save draft, publish, revalidate retried,
     discard, unpublish, delete, the last shown after the redirect to the list);
     `media-library-view.tsx` `saveNotice` server failures and success, plus a new delete success.
   - What stays inline: the publish "site not refreshed yet" warning with its Retry button (it
     carries an action the editor must take; Assumption 3) and the editor's "saved at" header status.
   - Remaining literal `role="alert"` in `apps/admin/src` after the change: `error-summary.tsx`
     (passes it to `Notice`) and the two field errors in `invite-dialog.tsx`. A guard test pins that.

4. **Skeletons while loading (OA 3).** `loading.tsx` route files render admin skeletons composed of
   `Skeleton` and `PageHeader`-shaped placeholders, inside a `role="status"` wrapper with
   `aria-busy="true"` and a visually hidden `common.loading` label:
   - `(app)/loading.tsx` → `PageSkeleton` (dashboard; also the fallback for every `(app)` route
     without its own file, e.g. people, settings, the content hub, the sections/SEO/belief lists).
   - `users/loading.tsx`, `roles/loading.tsx` → `TablePageSkeleton`.
   - `content/{posts,sermons,authors,topics,verses}/loading.tsx` → `ListPageSkeleton`;
     `content/media/loading.tsx` → `ListPageSkeleton variant="grid"`.
   - Every content editor route → `EditorPageSkeleton`: `[id]` and `new` of posts, sermons, authors,
     topics, verses; `[id]` of sections, seo, belief-collections; the fixed editors contact-form,
     event-banner, footer, location, menu, subscribe-form (19 editor files; 28 `loading.tsx` in all).
   - None for `(auth)`, `/no-access`, `not-found` (OA 3).
     The hand-rolled `Loader2 animate-spin` in `sermon-pdf-status-card.tsx:133` becomes
     `<Spinner label={t("pending")} />`, its visible twin text gets `aria-hidden` so the live region
     reads it once.

5. **No raw palette classes or `text-white` in `apps/admin/src`.** Replacements:
   `sermon-pdf-status-card.tsx:123` → `text-success-fg`; `seo-entry-editor.tsx:145/:194` →
   `text-warning-fg`; `media-upload-panel.tsx:440` → `text-warning-fg`; `user-table.tsx:94` status
   pill → `<Badge variant="success">` / `<Badge variant="neutral">`; `invite-dialog.tsx:150-151`
   disappear with the toast; `not-found.tsx:49` → `<Button asChild><Link …/></Button>` (default
   variant, `text-primary-foreground`, OA 6). The brand-mark exception list is empty today and lives
   in one constant in the guard test, documented in `design-system.md` (OA 6: logo artwork only).
   Also in this sweep, per the ticket's approach and OA 4:
   - `SegmentedToggle` replaces the three hand-rolled segmented controls: `verse-picker.tsx:196`
     (search/create), `media-picker.tsx:265` (library/upload, item disabled while uploading),
     `media-library-view.tsx:366` kind filter (`onValueChange` → `router.push(buildFilterHref(…))`).
   - `Pagination` replaces the three hand-rolled previous/next pagers: `content-list-view.tsx:361`,
     `authors-list-view.tsx:~240`, `media-library-view.tsx:470` (`linkComponent={Link}`; the
     "showing x-y of z" text stays beside it; labels from new `common.pagination.*` keys).
   - The rich-text style `<select>` (`rich-text/toolbar.tsx:91`) becomes `@idcr/ui` `Select` (`size`
     matching the 32px toolbar; `SelectContent onCloseAutoFocus={e => e.preventDefault()}` so focus
     returns to the editor, not the trigger).
   - `Tooltip` goes on the icon-only buttons only (OA 5), replacing `title=` where present:
     `rich-text/toolbar.tsx` `ToolbarButton`, `sortable-list.tsx` (up, down, remove),
     `media-field.tsx` (up, down, remove), `author-picker-field.tsx`, `platform-user-field.tsx` and
     `sermon-pickers.tsx` remove buttons. `aria-label` stays (touch never opens a tooltip).
   - Native buttons that stay native, as selectable tiles or an in-text link (same footing as the
     deliberately native checkbox cells): `error-summary.tsx:35`, `media-library-view.tsx:423` grid
     tile, `picker-dialog.tsx:155` item tile.

6. **Browser QA (heavy, OA 1)** runs on the admin Vercel preview before merge, light + dark, desktop
   - 375px, signed in with the standing staging QA account: dashboard, users, roles, posts / sermons
     / authors / topics / verses / media lists, the sermon editor. It checks the headers, an empty state
     (a search with no hits), skeletons (throttled navigation), toolbar tooltips, and toasts from
     non-destructive triggers only (a role-matrix save with no change, a media details save with no
     change, an entry draft save on a QA-owned draft); WCAG AA contrast; no console or hydration
     errors. The website preview gets a smoke pass (its toaster and pagination are untouched code paths).

7. `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local` green.

## Files to add or change, and the tests

### `packages/ui`

| File                                                                   | Change                                                     | How the test fails on the old code                                                    |
| ---------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `components/page-header/{PageHeader.tsx,PageHeader.test.tsx,index.ts}` | new                                                        | import fails                                                                          |
| `components/empty-state/{EmptyState.tsx,EmptyState.test.tsx,index.ts}` | new                                                        | import fails                                                                          |
| `components/skeleton/{Skeleton.tsx,Skeleton.test.tsx,index.ts}`        | new                                                        | import fails                                                                          |
| `components/tooltip/{Tooltip.tsx,Tooltip.test.tsx,index.ts}`           | new, `"use client"`, exports `TOOLTIP_CONTENT_CLASSES`     | import fails                                                                          |
| `components/sidebar/SidebarTooltip.tsx`                                | content classes from `TOOLTIP_CONTENT_CLASSES`             | existing Sidebar test stays green (no visual change)                                  |
| `components/toast/Toaster.tsx` (+ `Toast.test.tsx`)                    | `closeLabel`, `label` props                                | new case: close button named by `closeLabel`; region named by `label` (no name today) |
| `components/pagination/Pagination.tsx` (+ test)                        | `linkComponent` prop                                       | new case: a custom component receives `href` for page links                           |
| `src/index.ts`, `src/index.test.ts`                                    | export the four (+ props types, `TOOLTIP_CONTENT_CLASSES`) | `it.each` on the new names fails                                                      |

Test content: `PageHeader` renders one `h1` with the h3/h4 variant classes, description, actions,
breadcrumb, addon; `align="center"` adds `text-center`; an action `Button` keeps `max-md:min-h-11`
and `pointer-coarse:min-h-11`. `EmptyState` renders description, optional title element per
`titleAs`, icon wrapper `aria-hidden`, action, `sm` classes. `Skeleton` is `aria-hidden`,
`animate-pulse bg-muted`, merges `className`. `Tooltip` (user-event hover + focus) shows content with
`role="tooltip"`, content carries `TOOLTIP_CONTENT_CLASSES`, trigger is the child element with its
pointer-aware classes intact. The ui `design-tokens.test.ts` already scans new files (no arbitrary
sizes, named `z-*`, named shadows).

### `apps/admin`

| File                                                                                                                                                                                       | Change                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `src/app/[locale]/layout.tsx`                                                                                                                                                              | mount `<Toaster closeLabel label />`                                                               |
| `src/components/feedback/use-toasting-action.ts` (+ test)                                                                                                                                  | new hook (reading 3)                                                                               |
| `src/components/shell/page-skeletons.tsx` (+ test)                                                                                                                                         | `PageSkeleton`, `TablePageSkeleton`, `ListPageSkeleton`, `EditorPageSkeleton`, each taking `label` |
| 28 `loading.tsx` files (reading 4)                                                                                                                                                         | `async`, `getTranslations("common")`, return the skeleton                                          |
| the 14 title sites (reading 2)                                                                                                                                                             | `PageHeader`                                                                                       |
| the 7 empty-state files (reading 3)                                                                                                                                                        | `EmptyState`                                                                                       |
| `sign-out-button.tsx`, `roles/role-list.tsx`, `roles/permission-matrix.tsx`, `users/user-table.tsx`, `users/invite-dialog.tsx`, `content/entry-editor.tsx`, `media/media-library-view.tsx` | toasts (reading 3)                                                                                 |
| `(auth)/login/login-form.tsx`                                                                                                                                                              | error → `Notice variant="error"`; `PageHeader`                                                     |
| palette, segmented, pagination, select, tooltip sites (reading 5)                                                                                                                          | as listed                                                                                          |
| `messages/{es-AR,en-US}.json`, `messages/content/{shell,media}.{es-AR,en-US}.json`                                                                                                         | new keys below                                                                                     |

New message keys (both locales): `common.loading` ("Cargando…" / "Loading…"),
`common.notifications` ("Notificaciones" / "Notifications"), `common.pagination.{navigation,previous,
next,page}` (`page` takes `{page}`), `users.table.{statusUpdated,deleted}`, `roles.form.{created,
deleted}`, `content.toast.{draftSaved,discarded,unpublished,deleted}`, `contentMedia.details.deleted`.
Existing keys reused: `users.table.rolesSaved`, `roles.matrix.saved`, `users.invite.*Success` /
`deliveryFailed`, `content.dialogs.publish.success` / `revalidateRetried`, `contentMedia.details.saved`.

Tests (each red on the old code):

- `src/design-tokens.test.ts`, new describe "shared admin UI (ICR-250)":
  - no source file under `src` (tests excluded) contains `<h1` — fails today on 14 files;
  - literal `role="alert"` only in `components/content/error-summary.tsx` and
    `app/[locale]/(app)/users/invite-dialog.tsx` (max 2 there) — fails on sign-out, role-list,
    user-table, permission-matrix, login-form;
  - whole-tree raw palette: `(?<![\w-])(?:[\w-]+:)*(?:text|bg|border|ring|fill|stroke|from|via|to|
outline|decoration|divide|placeholder|caret|accent|shadow)-(?:slate|gray|zinc|neutral|stone|red|
orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)
-\d{2,3}` and `…-(?:white|black)(?![\w-])`, minus `BRAND_MARK_EXCEPTIONS = []` — fails on the 8
    lines of reading 5; the old two-file `it.each` is folded into it;
  - no `Loader2` import outside `@idcr/ui` — fails on `sermon-pdf-status-card.tsx`;
  - `app/[locale]/layout.tsx` contains `<Toaster` — fails today;
  - every route in a `REQUIRED_LOADING` list has a `loading.tsx` that imports from
    `@src/components/shell/page-skeletons` — fails (none exist);
  - none of `(auth)/**`, `no-access`, `not-found` has a `loading.tsx`.
- `src/components/feedback/use-toasting-action.test.tsx`: success → default toast with the success
  text; failure → destructive toast; a reason in `inlineReasons` → no toast, result returned; the
  toast still appears when the calling component unmounts right after (render `<Toaster />`).
- `src/components/shell/page-skeletons.test.tsx`: each skeleton has `role="status"`,
  `aria-busy="true"` and the label; no focusable element.
- Updated component tests (assert the toast text inside a rendered `<Toaster />`, and that no inline
  `role="alert"` remains): `shell/sign-out-button.test.tsx`, `users/invite-dialog.test.tsx`
  (sent, resent, delivery failed, action error; field errors still inline),
  `roles/permission-matrix.test.tsx`, `content/entry-editor.test.tsx` (forbidden → toast; publish
  success → toast; revalidate-failed stays an inline `Notice` with Retry),
  `content/media/media.test.tsx` (save success/failure toast, name check inline, kind filter is a
  `radiogroup`), `content/verse-picker.test.tsx` (radiogroup), `content/primitives.test.tsx`
  (sortable-list empty state + tooltip on hover), `content/rich-text/rich-text.test.tsx` (style
  `Select` changes the block style; tooltip on Bold hover), `shell/topbar.test.tsx` /
  `sidebar.test.tsx` if they assert sign-out or title markup. New `users/user-table.test.tsx` and
  `roles/role-list.test.tsx` cover status/delete/create toasts and the status `Badge`.
- `e2e/admin/shared-ui.smoke.spec.ts` (anonymous, preview/staging): on `/es-AR/login` and
  `/en-US/login`, exactly one `h1`, inside `[data-slot="page-header"]`; a region named
  "Notificaciones" / "Notifications" exists; no console error or hydration warning.

`.changeset/icr-250-admin-shared-ui.md`: `"@idcr/ui": minor`, `"@idcr/admin": minor`,
`"@idcr/web": patch` (consumes the changed `Toaster` and `Pagination`, no behaviour change).

## Assumptions

1. Page titles use Typography `h3` (24px desktop, 20px mobile), not the design artifact's 30px
   `.page-head h1`. Source: ticket Scope "Out: redesigning page layouts beyond the shared header",
   and 24px is what most admin pages show today; the artifact size is a separate, owner-visible
   change.
2. Center-aligned pages (login, reset, no-access, 403, 404) use `PageHeader align="center"`: the AC
   counts every `<h1>` in `apps/admin/src`, auth pages included (OA 3 excludes them from skeletons
   only).
3. The publish "site not refreshed" warning with its Retry button stays an inline `Notice`; every
   other `statusFeedback` becomes a toast. Source: OA 2 keeps inline what needs the user's action;
   a 5-second toast would drop a pending action.
4. A save-draft success now shows a toast as well as the existing "saved at" header text (OA 2
   "confirmations after a save become toasts"; the header line is persistent status, not feedback).
5. The invite dialog stays open after every outcome, as ICR-128 decided, and the result moves to a
   toast. Source: OA 2 and the ICR-128 comment in `invite-dialog.tsx` (retry without reopening).
6. An RBAC `invalid` refusal stays inline as `Notice` in create-role and invite (typed input the user
   fixes); in matrix, assignment, status and delete it is a toast (no typed field to fix). Source: OA 2.
7. The three prev/next pagers count as "the same control" as `Pagination` (OA 4), so they gain page
   numbers; `Pagination` gets `linkComponent` so paging keeps client navigation and the locale prefix.
8. `TOAST_LIMIT = 1` stays: a second toast replaces the first (ticket does not ask for stacking).
9. `Toaster` and `Pagination` gain optional props only; `apps/web` output is unchanged.
10. Skeletons for routes outside the owner's list come from the `(app)/loading.tsx` fallback, not new
    files (OA 3 names the list; no extra scope).
11. Error-summary link, media grid tile and picker tile stay native `<button>` (tiles and an in-text
    link, not `Button`-shaped controls; ticket approach: "where they are real controls").

## Documents to update

- `docs/architecture/design-system.md`: §4 diagram and count (26 → 30 primitives: PageHeader,
  EmptyState, Skeleton, Tooltip), "current reality" paragraph (four new primitives; RSC-safe vs
  `"use client"`; admin mounts the `Toaster` in `[locale]/layout.tsx`; the toast-vs-inline rule);
  §3d or a new short subsection: the brand-mark exception rule (logo artwork only; list empty; where
  the guard lives); §8: admin page titles unified at the `h3` variant (dashboard 30 → 24px, 404 36 →
  24px) and pagers gaining page numbers.
- `docs/architecture/monorepo-packages.md`: the primitive list and the `"use client"` list.
- Root `CLAUDE.md` (Monorepo layout paragraph): add the four primitives to the `@idcr/ui` list.

## Production steps

### At release time

None.

### Not at release time

None.
