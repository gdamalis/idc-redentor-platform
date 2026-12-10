# ICR-241: Core `@idcr/ui` primitives — package setup & migration of duplicated web/admin primitives

## Acceptance criteria reading

1. **AC1 — `@idcr/ui` exports the 14 core shared primitives using folder+barrel layout, semantic tokens, and unit test coverage.**
   - `packages/ui/package.json` declares `peerDependencies` (`react`, `react-dom`), adds the shared primitive runtime dependencies (`class-variance-authority`, `lucide-react`, `@radix-ui/react-slot`, `@radix-ui/react-label`, `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-select`, `@radix-ui/react-checkbox`, `@radix-ui/react-tooltip`), wires `lint` (`eslint .` using `@idcr/config/eslint.base.mjs`), and configures Vitest with `@vitejs/plugin-react`, `jsdom`, and `@testing-library/jest-dom/vitest`.
   - Every primitive lives under `packages/ui/src/components/<name>/<Name>.tsx` + `index.ts` (named exports, `interface` props, `cn()` class merging, semantic design tokens only — never unsafe foreground `text-destructive` or raw feedback palette utilities) and is re-exported from `packages/ui/src/index.ts` alongside `cn` and `LOGO`:
     - **Form & input:** `Button` (`buttonVariants`, `ButtonProps`), `Input` (`InputProps`), `Textarea` (`TextareaProps`), `Label` (`LabelProps`), `Checkbox` (`CheckboxProps`, Radix-backed with accessible label & hit-area support), `Select` (`Select`, `SelectGroup`, `SelectValue`, `SelectTrigger`, `SelectContent`, `SelectLabel`, `SelectItem`, `SelectSeparator`, `SelectScrollUpButton`, `SelectScrollDownButton`, Radix-backed with full keyboard navigation and `bg-popover`/`text-popover-foreground` dark-mode styling), `Field` (`FieldProps`).
     - **Overlays & actions:** `Dialog` (`Dialog`, `DialogTrigger`, `DialogClose`, `DialogPortal`, `DialogOverlay`, `DialogContent`, `DialogHeader`, `DialogFooter`, `DialogTitle`, `DialogDescription`, `DialogContentProps` — preserving the required localized `closeLabel: string` prop), `ConfirmDialog` (`ConfirmDialogProps`), `DropdownMenu` (compound Radix menu primitives with `variant?: "default" | "destructive"` on `DropdownMenuItem`), `ActionMenu` (`ActionMenuItem`, `ActionMenuProps` — preserving empty-items `null` return, `modal={false}`, `onCloseAutoFocus` focus-return race guard, and `text-destructive-text` destructive styling).
     - **Surfaces & data:** `Card` (`Card`, `CardHeader`, `CardFooter`, `CardTitle`, `CardDescription`, `CardContent`), `Table` (`Table`, `TableHeader`, `TableBody`, `TableFooter`, `TableHead`, `TableRow`, `TableCell`, `TableCaption` — semantic `<table>`/`<thead>`/`<tbody>`/`<tfoot>`/`<tr>`/`<th>`/`<td>`/`<caption>` with no extra wrapper `<div>`), `Notice` (`NoticeVariant`, `NoticeProps` — semantic feedback tokens `info-*`/`warning-*`/`success-*` and destructive wash with `text-destructive-text`).
   - RSC safety: `packages/ui/src/index.ts` itself carries **no** `"use client"` directive. Only client-interactive modules (`Label.tsx`, `Checkbox.tsx`, `Select.tsx`, `Dialog.tsx`, `ConfirmDialog.tsx`, `DropdownMenu.tsx`, `ActionMenu.tsx`) carry `"use client"`, so RSC pages/components (`ContentListView`, etc.) can import `Button`, `Input`, `Textarea`, `Field`, `Card`, `Table`, `Notice`, `cn`, and `LOGO` directly.
   - Unit tests live beside each primitive in `packages/ui/src/components/<name>/<Name>.test.tsx`, plus a `packages/ui/src/design-tokens.test.ts` invariant test guarding `packages/ui/src/components/**`.

2. **AC2 — Interactive primitives meet the pointer-aware hit-target standard: `>=44×44px` with zero overlap on mobile/coarse pointers, `>=32px` floor (`36px` default) on desktop.**
   - Verified against the installed `tailwindcss@4.1.17` and `tailwind-merge@3.0.2`: Tailwind v4 compiles `max-md:*` (`@media (width < 48rem)`) and `pointer-coarse:*` (`@media (pointer: coarse)`), and `tailwind-merge` preserves them alongside caller height overrides (e.g. `h-12`, `h-14`, `size-8`).
   - Because `min-height`/`min-width` expand the actual layout box rather than negative-inset `::before` halos, flex/grid gaps separate neighboring controls with zero overlap, larger caller overrides (`h-12`/`h-14`) are never shrunk, and tablets (`>= md` with `pointer: coarse`) never lose their 44px floor to an `md:` reset.
   - Per-primitive sizing:
     - `Button`:
       - `default`: `h-9 px-4 py-2 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11` (36px desktop / ≥44×44px mobile & coarse)
       - `sm`: `h-8 rounded-md px-3 text-xs max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11` (32px desktop / ≥44×44px mobile & coarse)
       - `lg`: `h-10 rounded-md px-8 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11` (40px desktop / ≥44×44px mobile & coarse)
       - `icon`: `size-9 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11` (36×36px desktop / ≥44×44px mobile & coarse)
     - `Input`: `h-9 max-md:min-h-11 pointer-coarse:min-h-11` with `text-base md:text-sm` (prevents iOS auto-zoom on mobile while keeping 14px on desktop) and contained inset focus ring (`focus-visible:border-ring focus-visible:inset-ring-1 focus-visible:inset-ring-ring focus-visible:outline-none`).
     - `Textarea`: `min-h-24` (96px, already `>=44px` on all pointers) with `text-base md:text-sm` and the same contained inset focus ring.
     - `Checkbox`: `CheckboxPrimitive.Root` itself is a centered `inline-flex size-8 max-md:size-11 pointer-coarse:size-11 shrink-0 items-center justify-center` button wrapping the `16×16px` (`size-4`) visual indicator box (so both `[role="checkbox"]` standalone and the optional `<label>` wrapper measure `>=32×32px` on desktop and `>=44×44px` on mobile/coarse with zero overlap). When `label` is supplied without an explicit `id`, `React.useId()` links `<label htmlFor={resolvedId}>` to the checkbox.
     - `SelectTrigger`: `h-9 max-md:min-h-11 pointer-coarse:min-h-11` with contained inset focus ring; `SelectItem`: `min-h-8 max-md:min-h-11 pointer-coarse:min-h-11`.
     - `DialogContent` close (`X`) button: `size-8 max-md:size-11 pointer-coarse:size-11` positioned at `right-2 top-2` (replacing the 16×16px button); `DialogHeader` right padding bumped from `pr-6` to `pr-10` so titles never collide with the 44px touch target.
     - `DropdownMenuItem` / `DropdownMenuCheckboxItem` / `DropdownMenuRadioItem` / `DropdownMenuSubTrigger` (and `ActionMenu` items via composition): `min-h-8 max-md:min-h-11 pointer-coarse:min-h-11`; `ActionMenu` trigger uses `Button size="icon"`.
   - Retire all tiny (`h-6`/`h-7`/`size-7`) interactive control overrides in `apps/admin` callers (8 files) and switch `apps/admin/src/components/theme/theme-toggle.tsx` to `Button variant="outline" size="icon"` so the topbar theme toggle also meets the 44×44px mobile/touch target on every admin screen.

3. **AC3 — `apps/admin/src/components/ui/` is removed; duplicated `button`/`input`/`textarea`/`label`/`card` in `apps/web/src/components/ui/` are removed and repointed to `@idcr/ui`.**
   - All ~148 import sites across `apps/admin/src/` are repointed from `@src/components/ui/*` to `@idcr/ui`.
   - All 7 `Select` callers (`content-list-view.tsx`, `site-page-select.tsx`, `verse-editor.tsx`, `verse-picker.tsx`, `footer-editor.tsx`, `belief-collection-editor.tsx`, `post-editor.tsx`) are migrated to the compound Radix `Select` API (using non-empty sentinel values `"__all__"` / `"__none__"` where empty options existed, since Radix `SelectItem` forbids `value=""`).
   - All 5 `Checkbox` callers (`post-editor.tsx`, `topic-editor.tsx`, `sermon-editor.tsx`, `media-library-view.tsx`, `media-upload-panel.tsx`) are migrated from `onChange={(e) => ... e.target.checked}` to `onCheckedChange={(checked) => ... checked === true}`.
   - `apps/admin/src/components/ui/` (11 primitives + `dialog.test.tsx` + `input.test.tsx`, migrated and expanded into `packages/ui`) is deleted completely.
   - All 8 `apps/web/src/` callers (`form.tsx`, `BlogPostCard.tsx`, `OurMissionCta.tsx`, `SermonCard.tsx`, `formFields.tsx`, `ContactForm.tsx`, `Navbar.tsx`, `ConsentBanner.tsx`) are repointed to `@idcr/ui`; `apps/web/src/components/ui/form.tsx` replaces its type-only `@radix-ui/react-label` import with `React.ComponentRef<typeof Label>` / `React.ComponentPropsWithoutRef<typeof Label>`.
   - `apps/web/src/components/ui/{button/,input.tsx,textarea.tsx,label.tsx,card.tsx}` are deleted.
   - Redundant dependencies are removed and `pnpm-lock.yaml` regenerated:
     - `apps/admin/package.json`: remove `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-slot`, `class-variance-authority`.
     - `apps/web/package.json`: remove `@radix-ui/react-label` (keep `@radix-ui/react-slot`, `@radix-ui/react-toast`, `class-variance-authority` because out-of-scope `form.tsx` and `toast.tsx` still import them directly).

4. **AC4 — Browser QA on both `previewAdmin` and `preview` verifies rendered styling, light + dark modes, and mobile (`375px`) `>=44px` touch targets.**
   - `previewAdmin` (`idc-redentor-admin`): login, `/users`, `/roles`, and `/content` editors + dialogs + action menus + Radix selects + checkboxes in light and dark mode, desktop (`>= md`) and mobile (`375px`) viewports (verifying Tailwind `@source "../../../../packages/ui"` compiles all classes from `packages/ui`, dark popovers render with `bg-popover`, and interactive targets measure `>=44×44px` at `375px` with zero overlap and `>=32px` on desktop).
   - `preview` (`idc-redentor-web`): home, contact form, blog/sermon cards & buttons in light and dark mode, desktop and mobile (`375px`) viewports (verifying rendered `@idcr/ui` `Button`, `Input`, `Textarea`, `Label`, `Card` styling and `>=44px` mobile touch targets; no live form submission under `no-POST`).

5. **AC5 — Full local verification stack is green, with a Changesets `minor` for `@idcr/ui`.**
   - `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` all pass.
   - Add `.changeset/icr-241-core-idcr-ui-primitives.md` with `"@idcr/ui": minor` (new public component exports per `docs/architecture/versioning.md`; cascades a patch to `@idcr/web` and `@idcr/admin` automatically via `updateInternalDependencies: "patch"`).

---

## Files to add or change, and tests

### Production files

**1. `packages/ui` package config & entry:**

- `packages/ui/package.json` — add `peerDependencies` (`react`, `react-dom`), `dependencies` (`class-variance-authority`, `lucide-react`, `@radix-ui/react-slot`, `@radix-ui/react-label`, `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-select`, `@radix-ui/react-checkbox`, `@radix-ui/react-tooltip`), `devDependencies` (`@testing-library/jest-dom`, `@testing-library/react`, `@testing-library/user-event`, `@types/react`, `@types/react-dom`, `@vitejs/plugin-react`, `eslint`, `jsdom`, `react`, `react-dom`), `lint` + `test:watch` scripts, and `lint-staged`.
- `packages/ui/eslint.config.mjs` — new; spreads `eslintBase` from `@idcr/config/eslint.base.mjs` (mirrors `packages/content/eslint.config.mjs`).
- `packages/ui/vitest.config.ts` — add `@vitejs/plugin-react`, `environment: "jsdom"`, `setupFiles: ["./vitest.setup.ts"]`.
- `packages/ui/vitest.setup.ts` — new; imports `@testing-library/jest-dom/vitest` and installs jsdom polyfills required by Radix Select/Popover (`hasPointerCapture`, `setPointerCapture`, `releasePointerCapture`, `scrollIntoView`, `ResizeObserver`).
- `packages/ui/src/index.ts` — export `cn`, `LOGO`, and all 14 primitives + subcomponents + prop interfaces/types.

**2. `packages/ui` core primitives (folder+barrel):**

- `packages/ui/src/components/button/{Button.tsx,index.ts}`
- `packages/ui/src/components/input/{Input.tsx,index.ts}`
- `packages/ui/src/components/textarea/{Textarea.tsx,index.ts}`
- `packages/ui/src/components/label/{Label.tsx,index.ts}`
- `packages/ui/src/components/checkbox/{Checkbox.tsx,index.ts}`
- `packages/ui/src/components/select/{Select.tsx,index.ts}`
- `packages/ui/src/components/field/{Field.tsx,index.ts}`
- `packages/ui/src/components/dialog/{Dialog.tsx,index.ts}`
- `packages/ui/src/components/confirm-dialog/{ConfirmDialog.tsx,index.ts}`
- `packages/ui/src/components/dropdown-menu/{DropdownMenu.tsx,index.ts}`
- `packages/ui/src/components/action-menu/{ActionMenu.tsx,index.ts}`
- `packages/ui/src/components/card/{Card.tsx,index.ts}`
- `packages/ui/src/components/table/{Table.tsx,index.ts}`
- `packages/ui/src/components/notice/{Notice.tsx,index.ts}`

**3. `apps/admin` migration & cleanup:**

- Delete `apps/admin/src/components/ui/` (`action-menu.tsx`, `button.tsx`, `checkbox.tsx`, `confirm-dialog.tsx`, `dialog.tsx`, `dialog.test.tsx`, `field.tsx`, `input.tsx`, `input.test.tsx`, `notice.tsx`, `select.tsx`, `table.tsx`, `textarea.tsx`).
- Update all ~148 import sites across `apps/admin/src/**` to import from `@idcr/ui`.
- Migrate the 7 `Select` callers to compound Radix `Select`:
  - `apps/admin/src/components/content/content-list-view.tsx` (RSC `<form method="GET">`: `<Select name="status" defaultValue={currentStatus || "__all__"}>` + `<SelectTrigger id="content-status-filter" className="sm:w-52">`; `parseListSearchParams` already maps `"__all__"` to `""`)
  - `apps/admin/src/components/content/site/site-page-select.tsx` (sentinel `"__none__"`)
  - `apps/admin/src/components/content/editorial/post-editor.tsx` (category sentinel `"__none__"`, preserves unknown stored category option)
  - `apps/admin/src/components/content/site/footer-editor.tsx`
  - `apps/admin/src/components/content/site/belief-collection-editor.tsx`
  - `apps/admin/src/components/content/verse-editor.tsx` (version + book selects)
  - `apps/admin/src/components/content/verse-picker.tsx` (book + ES/EN version selects)
- Migrate the 5 `Checkbox` callers from `onChange` to `onCheckedChange`:
  - `apps/admin/src/components/content/editorial/post-editor.tsx`
  - `apps/admin/src/components/content/editorial/topic-editor.tsx`
  - `apps/admin/src/components/content/sermons/sermon-editor.tsx` (3 checkboxes: publish notify + ES/EN audio languages)
  - `apps/admin/src/components/content/media/media-library-view.tsx`
  - `apps/admin/src/components/content/media/media-upload-panel.tsx`
- Retire sub-32px (`h-6`/`h-7`/`size-7`) interactive control overrides and align topbar theme button:
  - `apps/admin/src/components/shell/locale-switcher.tsx` (drop `h-7`)
  - `apps/admin/src/components/theme/theme-toggle.tsx` (use `Button variant="outline" size="icon"` from `@idcr/ui`)
  - `apps/admin/src/components/content/localized-field.tsx` (drop `h-6` on 2 buttons)
  - `apps/admin/src/components/content/slug-field.tsx` (drop `h-7`)
  - `apps/admin/src/components/content/editorial/platform-user-field.tsx` (drop `h-7`)
  - `apps/admin/src/components/content/rich-text/rich-text-editor.tsx` (drop `h-6` on 2 link-bar buttons)
  - `apps/admin/src/components/content/sermons/sermon-pickers.tsx` (drop `h-7`, lift `size-7` to `size-8`)
  - `apps/admin/src/components/content/sermons/sermon-scripture-field.tsx` (drop `h-7` on button; wrap edit `<Link>` with `Button asChild variant="ghost" size="sm"`)
  - `apps/admin/src/components/content/sermons/sermon-embedded-media-node-view.tsx` (drop `h-7` on 6 buttons; wrap PDF `<a>` with `Button asChild variant="outline" size="sm"`)
- `apps/admin/package.json` — remove `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-slot`, `class-variance-authority`.
- `apps/admin/vitest.setup.ts` — add jsdom pointer-capture / `scrollIntoView` / `ResizeObserver` polyfills for Radix `Select` tests.

**4. `apps/web` migration & cleanup:**

- Delete `apps/web/src/components/ui/button/` (`Button.tsx`, `index.ts`), `input.tsx`, `textarea.tsx`, `label.tsx`, `card.tsx`.
- Repoint imports to `@idcr/ui` in:
  - `apps/web/src/components/ui/form.tsx` (also drop `@radix-ui/react-label` type import in favor of `React.ComponentRef<typeof Label>` / `React.ComponentPropsWithoutRef<typeof Label>`)
  - `apps/web/src/components/features/blog-section/BlogPostCard.tsx`
  - `apps/web/src/components/features/our-mission-cta/OurMissionCta.tsx`
  - `apps/web/src/components/features/sermon-section/SermonCard.tsx`
  - `apps/web/src/components/features/contact-form/formFields.tsx`
  - `apps/web/src/components/features/contact-form/ContactForm.tsx`
  - `apps/web/src/components/shared/navbar/Navbar.tsx`
  - `apps/web/src/components/shared/consent-banner/ConsentBanner.tsx`
- `apps/web/package.json` — remove `@radix-ui/react-label`.

**5. Workspace lockfile & Changeset:**

- `pnpm-lock.yaml` — regenerated via `pnpm install` after dependency changes (load-bearing for Vercel `pnpm install --frozen-lockfile`).
- `.changeset/icr-241-core-idcr-ui-primitives.md` — `"@idcr/ui": minor`.

### Tests, and how each fails on the old code

- **`packages/ui/src/components/button/Button.test.tsx`** — tests all variants, desktop sizes (`h-9`/`h-8`/`h-10`/`size-9`), pointer-aware touch classes (`max-md:min-h-11`, `pointer-coarse:min-h-11`), `asChild` Slot composition, ref forwarding, and `className` merging (e.g. `h-14` preserved alongside `max-md:min-h-11`). _Fails on old code:_ `@idcr/ui` does not export `Button` or `buttonVariants`.
- **`packages/ui/src/components/input/Input.test.tsx`** — migrates and expands `apps/admin/src/components/ui/input.test.tsx`: asserts contained inset focus ring (`focus-visible:inset-ring-1`, `focus-visible:inset-ring-ring`, no `focus-visible:ring-1`), pointer-aware height (`h-9`, `max-md:min-h-11`, `pointer-coarse:min-h-11`), ref forwarding, and standard HTML attributes. _Fails on old code:_ `@idcr/ui` does not export `Input`.
- **`packages/ui/src/components/textarea/Textarea.test.tsx`** — asserts `min-h-24`, contained inset focus ring, `cn()` merge, ref forwarding. _Fails on old code:_ `@idcr/ui` does not export `Textarea`.
- **`packages/ui/src/components/label/Label.test.tsx`** — asserts Radix `Label` renders `<label>`, forwards `htmlFor` + ref, and merges `className`. _Fails on old code:_ `@idcr/ui` does not export `Label`.
- **`packages/ui/src/components/checkbox/Checkbox.test.tsx`** — asserts Radix `role="checkbox"` checked/unchecked/indeterminate/disabled states, `onCheckedChange` callback, pointer-aware hit area (`size-8`, `max-md:size-11`, `pointer-coarse:size-11`), and `<label>` association (with explicit and auto-generated `id`). _Fails on old code:_ `@idcr/ui` does not export `Checkbox`.
- **`packages/ui/src/components/select/Select.test.tsx`** — asserts Radix `Select` opens on click/keyboard, selects an option and fires `onValueChange`, renders dark-mode popover tokens (`bg-popover`, `text-popover-foreground`), and applies pointer-aware trigger/item classes. _Fails on old code:_ `@idcr/ui` does not export `Select*`.
- **`packages/ui/src/components/field/Field.test.tsx`** — asserts label/`htmlFor`, `data-field-path`, `requiredToPublish` + `requiredMarkLabel`, `hint`, and `role="alert"` error using `text-destructive-text`. _Fails on old code:_ `@idcr/ui` does not export `Field`.
- **`packages/ui/src/components/dialog/Dialog.test.tsx`** — migrates and expands `apps/admin/src/components/ui/dialog.test.tsx`: asserts caller-supplied required `closeLabel` accessible name, pointer-aware close button classes (`size-8`, `max-md:size-11`, `pointer-coarse:size-11`), and `DialogTitle`/`DialogDescription` rendering. _Fails on old code:_ `@idcr/ui` does not export `Dialog*`.
- **`packages/ui/src/components/confirm-dialog/ConfirmDialog.test.tsx`** — asserts confirm/cancel actions, `variant="destructive"`, `isPending`/`confirmDisabled` states, `hideCancel`, and `closeLabel`. _Fails on old code:_ `@idcr/ui` does not export `ConfirmDialog`.
- **`packages/ui/src/components/dropdown-menu/DropdownMenu.test.tsx`** — asserts Radix trigger opens menu, keyboard/click item selection, `variant="destructive"` uses `text-destructive-text`, and pointer-aware item hit-target classes. _Fails on old code:_ `@idcr/ui` does not export `DropdownMenu*`.
- **`packages/ui/src/components/action-menu/ActionMenu.test.tsx`** — asserts `null` render on empty `items`, trigger opens popover with `items` + `hint`, destructive item uses `text-destructive-text`, disabled item does not invoke `onSelect`, and selecting an item invokes `onSelect` asynchronously (`setTimeout(..., 0)`). _Fails on old code:_ `@idcr/ui` does not export `ActionMenu`.
- **`packages/ui/src/components/card/Card.test.tsx`** — asserts semantic `Card` + subcomponents (`CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`), `bg-card`, `border-border`, and ref forwarding. _Fails on old code:_ `@idcr/ui` does not export `Card*`.
- **`packages/ui/src/components/table/Table.test.tsx`** — asserts genuine `<table>`/`<thead>`/`<tbody>`/`<tfoot>`/`<tr>`/`<th>`/`<td>`/`<caption>` DOM hierarchy with no extra wrapper div and ref forwarding. _Fails on old code:_ `@idcr/ui` does not export `Table*`.
- **`packages/ui/src/components/notice/Notice.test.tsx`** — asserts all four variants (`info`, `warning`, `error`, `success`), semantic feedback classes, default ARIA roles (`status` vs `alert`), `title`, and `actions` slot. _Fails on old code:_ `@idcr/ui` does not export `Notice`.
- **`packages/ui/src/design-tokens.test.ts`** — asserts `packages/ui/src/components/**` is non-empty, never uses foreground `text-destructive`, and `Notice.tsx` never uses raw Tailwind feedback palette classes (`blue|amber|emerald|purple-\d{2,3}`). _Fails on old code:_ `packages/ui/src/components/` does not exist yet.
- **`apps/admin/src/design-tokens.test.ts`** (updated) — drops the deleted `components/ui/notice.tsx` path (now guarded in `packages/ui/src/design-tokens.test.ts`) while retaining `components/content/status-chip.tsx`, zero `text-destructive`, and `@source` checks. _Fails on old code after deletion_ if left referencing the removed file.
- **Updated `apps/admin` Radix `Select` tests:**
  - `apps/admin/src/components/content/editorial/post-editor.test.tsx` — update line 415 from `user.selectOptions` to Radix combobox click + option selection.
  - `apps/admin/src/components/content/site/site-primitives.test.tsx` — update `SitePageSelect` test to open the Radix combobox, assert the 7 options (`noTargetPage` + 6 `SITE_PAGES`), and select `"come-meet-us"` and the empty sentinel option.
  - `apps/admin/src/components/content/site/globals-editors.test.tsx` — update `FooterEditor` platform options assertion to open the Radix combobox and assert the 3 platform options (`Facebook`, `Instagram`, `YouTube`).

---

## Assumptions

1. **Native HTML form checkboxes and TipTap toolbar `<select>` stay native.** `apps/admin/src/app/[locale]/(app)/roles/permission-matrix.tsx` relies on HTML `<input type="checkbox" form="role-form-...">` (asserted in `permission-matrix.test.tsx`), `invite-dialog.tsx` and `user-table.tsx` submit `roleIds` via native `FormData`, and `rich-text/toolbar.tsx` uses a native `<select>` so ProseMirror keeps editor selection focus. Settled by existing tests (`permission-matrix.test.tsx`, `rich-text.test.tsx`) and ticket Scope §2–3 (migrating the 11 files in `apps/admin/src/components/ui/`).
2. **`apps/web/src/components/ui/dropdown/` (Headless UI) stays untouched.** Ticket Out of Scope explicitly defers `@headlessui`/`@heroicons` removal and `Typography`/`Divider`/`Toast` convergence to `ICR-37`.
3. **`@radix-ui/react-tooltip` is added to `packages/ui/package.json` now.** Explicitly requested in ticket Scope §1 to prepare `packages/ui` for the next ticket's `Sidebar` primitive in `P-ICR-6`.
4. **`apps/web/package.json` keeps `@radix-ui/react-slot`, `@radix-ui/react-toast`, and `class-variance-authority`, and removes `@radix-ui/react-label`.** Direct imports remain in out-of-scope `apps/web/src/components/ui/form.tsx` (`Slot`) and `toast.tsx` (`@radix-ui/react-toast`, `cva`), whereas `form.tsx`'s type-only `@radix-ui/react-label` import is replaced by `Label` from `@idcr/ui`. Settled by direct inspection of `apps/web/src/components/ui/{form,toast}.tsx` and ticket Scope §3.
5. **Sentinel values (`"__all__"` / `"__none__"`) replace empty `value=""` options in Radix `Select`.** Radix `SelectItem` throws on `value=""`. In `ContentListView` (`<form method="GET">`), `parseListSearchParams` (`apps/admin/src/app/[locale]/(app)/content/shell-helpers.tsx`) already maps any status outside `"draft" | "changed" | "published"` to `""`, so `"__all__"` preserves exact URL-filter behavior without adding client JS to the RSC.
6. **`ThemeToggle` in `apps/admin` adopts `@idcr/ui` `Button` (`variant="outline" size="icon"`).** It is rendered in the shared admin `Topbar` on every screen checked by AC4; switching from raw `<button className="h-9 w-9">` to `@idcr/ui` `Button` ensures the topbar clears the 44×44px mobile touch-target requirement alongside `LocaleSwitcher` and `SignOutButton`. Settled by AC2 and AC4.
7. **Changeset bump is `minor` for `@idcr/ui`.** Ticket AC5 asks for a Changesets minor/patch for `@idcr/ui`; `docs/architecture/versioning.md` maps `feat` (14 new exported primitives) to `minor`, automatically cascading a patch to `@idcr/web` and `@idcr/admin`.

---

## Documents to update

- `docs/architecture/design-system.md` — update §4 ("Current reality"), §5 (migration table status for the 14 shipped `@idcr/ui` primitives and removed `apps/admin/src/components/ui/` + 5 migrated `apps/web` primitives), §6 (Radix deps & `peerDependencies` now installed in `packages/ui`), §7 (close the `apps/admin/src/components/ui/{button,input}.tsx` flat-file defect), and §8 (record the locked pointer-aware hit-target ruling: `>=44×44px` on `pointer: coarse` / `< md`, `>=32px` floor / `36px` default on `pointer: fine` / `>= md`).
- `docs/architecture/monorepo-packages.md` — update §1 `@idcr/ui` surface (`exports`, 14 core shared primitives in folder+barrel layout, `peerDependencies`, `lint` + Vitest/jsdom testing setup).
- `CLAUDE.md` — update the `packages/ui` parenthetical in the Monorepo layout paragraph (`CLAUDE.md:13`) so it reflects that `@idcr/ui` now exports the core shared UI primitives in addition to `cn()`, `LOGO`, and `tokens.css`.

---

## Production steps

### At release time

None.

### Not at release time

None.
