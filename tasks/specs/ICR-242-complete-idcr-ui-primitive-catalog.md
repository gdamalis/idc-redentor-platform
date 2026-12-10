# ICR-242: Complete `@idcr/ui` primitive catalog (`Badge`, `Avatar`, `Tabs`, `Pagination`, `SegmentedToggle`, `Sidebar`)

## Acceptance criteria reading

1. **AC1 — `@idcr/ui` exports `Badge`, `Avatar`, `Tabs`, `Pagination`, `SegmentedToggle`, and `Sidebar` (completing all 14 system primitives from `docs/architecture/design-system.md` §4–§5) with unit tests covering rendering, variants, and keyboard/ARIA behavior.**
   - Add the three remaining Radix dependencies to `packages/ui/package.json` (verified against current official npm/Radix releases supporting React 19):
     - `@radix-ui/react-avatar@^1.3.4`
     - `@radix-ui/react-tabs@^1.2.4`
     - `@radix-ui/react-toggle-group@^1.2.4`
     - (`@radix-ui/react-tooltip@^1.4.4` and `@radix-ui/react-slot@^1.2.4` are already installed in `packages/ui/package.json`.)
     - Regenerate `pnpm-lock.yaml` via `pnpm install` (load-bearing for Vercel `pnpm install --frozen-lockfile`).
   - Every new primitive follows the `@idcr/ui` folder+barrel convention (`packages/ui/src/components/<name>/<Name>.tsx`, `index.ts`, `<Name>.test.tsx`), uses named exports, `interface` prop types, `const` maps (no enums, no classes), `cn()`, `cva` where variant-driven, `React.forwardRef`, and semantic tokens from `packages/ui/src/tokens.css` only (never unsafe foreground `text-destructive`, never raw Tailwind feedback palette classes `blue|amber|emerald|purple-\d{2,3}`, and zero edits to `tokens.css` so `tasks/specs/design-system/styles.css` parity stays intact).
   - **RSC safety:** `packages/ui/src/index.ts` carries **no** `"use client"` directive. Pure presentation primitives (`Badge`, `Pagination`, and the structural `Sidebar` containers/items in `Sidebar.tsx`) carry **no** `"use client"` so Server Components (`StatusChip`, `AuthorsListView`, `apps/admin` `Sidebar`) render them directly on the server. Only interactive Radix modules (`Avatar.tsx`, `Tabs.tsx`, `SegmentedToggle.tsx`, `SidebarTooltip.tsx`) carry `"use client"`.
   - **Exact APIs and WCAG AA token pairings (all verified `>= 4.5:1` in light and dark over `--card` and `--background`):**
     1. **`Badge`** (`packages/ui/src/components/badge/{Badge.tsx,index.ts}`, RSC-safe):
        - Exports: `Badge`, `badgeVariants`, `type BadgeProps`, `type BadgeVariant`.
        - Props: `BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants>` plus `readonly dot?: boolean`.
        - Base classes: `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium`.
        - 10 variants (`defaultVariants: { variant: "neutral" }`):
          - `active`: `border-transparent bg-status-active-bg text-status-active-fg` (dot: `bg-status-active-fg`) — 4.77:1 / 6.79:1 (`--card`), 4.57:1 / 7.33:1 (`--background`).
          - `occasional`: `border-transparent bg-status-occ-bg text-status-occ-fg` (dot: `bg-status-occ-fg`) — 4.80:1 / 6.46:1 (`--card`), 4.61:1 / 6.94:1 (`--background`).
          - `inactive`: `border-transparent bg-status-inactive-bg text-status-inactive-fg` (dot: `bg-status-inactive-fg`) — 4.89:1 / 5.50:1 (`--card`), 4.69:1 / 5.91:1 (`--background`).
          - `gold`: `border-gold/40 bg-gold/12 text-status-occ-fg dark:bg-gold/15 dark:text-gold` (dot: `bg-status-occ-fg dark:bg-gold`) — light `--gold` (`35 45% 46%`) is graphical-only (3.64:1 on `--card`, 3.09:1 on `gold/15`), so light text pairs the same `35°` hue `--status-occ-fg` over `bg-gold/12` (4.88:1 `--card` / 4.68:1 `--background`), while dark uses `--gold` over `bg-gold/15` (5.07:1 `--card` / 5.47:1 `--background`).
          - `info`: `border-info-border bg-info-bg text-info-fg` (dot: `bg-info-fg`) — 7.12:1 / 6.47:1.
          - `warning`: `border-warning-border bg-warning-bg text-warning-fg` (dot: `bg-warning-fg`) — 6.28:1 / 7.48:1.
          - `success`: `border-success-border bg-success-bg text-success-fg` (dot: `bg-success-fg`) — 5.96:1 / 7.34:1.
          - `review`: `border-review-border bg-review-bg text-review-fg` (dot: `bg-review-fg`) — 7.42:1 / 6.18:1.
          - `destructive`: `border-transparent bg-destructive text-destructive-foreground` (dot: `bg-destructive-foreground`) — solid badge fill per `design-system.md §3a` (4.99:1 light / 9.56:1 dark).
          - `neutral`: `border-border bg-muted text-status-inactive-fg` (dot: `bg-status-inactive-fg`) — matches `.badge.b-neutral` in `design-system.md §3c` (5.18:1 light / 5.70:1 dark).
        - When `dot` is `true`, renders `<span className={cn("size-2 shrink-0 rounded-full", DOT_CLASSES[resolvedVariant])} aria-hidden="true" />` before `{children}`.
     2. **`Avatar`** (`packages/ui/src/components/avatar/{Avatar.tsx,index.ts}`, `"use client"`):
        - Wraps `@radix-ui/react-avatar` (`Root`, `Image`, `Fallback`).
        - Exports: `Avatar`, `AvatarImage`, `AvatarFallback`, `avatarVariants`, `type AvatarProps`, `type AvatarImageProps`, `type AvatarFallbackProps`, `type AvatarSize`.
        - Size variants (`defaultVariants: { size: "md" }`, matching `Avatar.html` / `styles.css`):
          - `sm`: `size-7 text-[11px]` (28×28px)
          - `md`: `size-8 text-xs` (32×32px)
          - `lg`: `size-11 text-sm` (44×44px)
        - `Avatar`: `relative inline-flex shrink-0 select-none overflow-hidden rounded-full`.
        - `AvatarImage`: `aspect-square size-full object-cover`.
        - `AvatarFallback`: `flex size-full items-center justify-center rounded-full bg-primary/12 font-semibold text-primary` (5.64:1 light / 4.71:1 dark over `--card`; 5.41:1 / 5.08:1 over `--background`; 5.42:1 / 5.06:1 over `--sidebar`). Does not force `aria-hidden` so standalone avatars can supply `aria-label` while adjacent-to-name callers pass `aria-hidden="true"`.
     3. **`Tabs`** (`packages/ui/src/components/tabs/{Tabs.tsx,index.ts}`, `"use client"`):
        - Wraps `@radix-ui/react-tabs` (`Root`, `List`, `Trigger`, `Content`).
        - Exports: `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`, `type TabsProps`, `type TabsListProps`, `type TabsTriggerProps`, `type TabsContentProps`.
        - Supports controlled (`value` / `onValueChange`) and uncontrolled (`defaultValue`) usage with or without `TabsContent` (required by `LocaleTabs`, which renders fields outside the tablist in `entry-editor.tsx`).
        - `TabsList`: `inline-flex items-center gap-1 border-b border-border`.
        - `TabsTrigger`: underline active indicator (`-mb-px border-b-2 border-transparent text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-primary`), focus-visible ring (`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1`), disabled styling (`disabled:pointer-events-none disabled:opacity-45`), and optional `readonly badge?: React.ReactNode` slot rendered beside `{children}` (`gap-2`).
        - `TabsContent`: `mt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`.
     4. **`Pagination`** (`packages/ui/src/components/pagination/{Pagination.tsx,index.ts}`, RSC-safe):
        - Composed from `@idcr/ui` `Button` (`variant="default"` for active page, `variant="outline"` for inactive/prev/next, `size="icon"`) and `lucide-react` (`ChevronLeft`, `ChevronRight`).
        - Exports: `Pagination`, `getPaginationRange`, `type PaginationProps`, `type PaginationLabels`, `type PaginationItem`.
        - Required `labels: PaginationLabels` (`navigation: string`, `previous: string`, `next: string`, `page: (page: number) => string`) — zero hardcoded English fallback strings.
        - Supports both client callbacks (`onPageChange?: (page: number) => void`) and server links (`getPageHref?: (page: number) => string`, rendering `<Button asChild><a href={...}>` when not disabled).
        - Pure helper `getPaginationRange(page, totalPages, siblingCount = 1)`: returns full `[1..totalPages]` when `totalPages <= siblingCount * 2 + 5` (7 pages for `siblingCount = 1`, matching `Pagination.html` / `design-system.md §8`), or truncated `[1, "ellipsis", ..., totalPages]` for larger sets; renders ellipsis as non-interactive `<span aria-hidden="true">` (never a button).
        - Active page sets `aria-current="page"`; Prev/Next disable at bounds (`page <= 1` / `page >= totalPages`). Returns `null` when `totalPages <= 1`.
     5. **`SegmentedToggle`** (`packages/ui/src/components/segmented-toggle/{SegmentedToggle.tsx,index.ts}`, `"use client"`):
        - Wraps `@radix-ui/react-toggle-group` (`Root` with `type="single"`, `Item`), giving `role="radiogroup"` / `role="radio"`, `aria-checked`, and roving keyboard focus (`ArrowLeft`/`ArrowRight`/`Home`/`End`).
        - Exports: `SegmentedToggle`, `SegmentedToggleItem`, `type SegmentedToggleProps`, `type SegmentedToggleItemProps`.
        - Props on `SegmentedToggle`: `value?: string`, `defaultValue?: string`, `onValueChange?: (value: string) => void`, `allowDeselect?: boolean` (defaults to `false` — guards both controlled and uncontrolled modes so clicking the active option does not blank the selection), `disabled?: boolean`, plus `aria-label` / standard div props.
        - Root classes: `inline-flex items-center gap-1 rounded-full border border-border bg-card p-0.5`.
        - `SegmentedToggleItem`: supports `size?: "sm" | "default"` (`default` = `h-9`, `sm` = `h-8`), `data-[state=on]:bg-primary data-[state=on]:text-primary-foreground` (6.50:1 light / 6.01:1 dark), inactive `text-muted-foreground hover:text-foreground`, `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1`.
     6. **`Sidebar`** (`packages/ui/src/components/sidebar/{Sidebar.tsx,SidebarTooltip.tsx,index.ts}`):
        - Split across two files inside `components/sidebar/` so layout containers stay RSC-safe while the tooltip rail uses `"use client"`:
          - `Sidebar.tsx` (RSC-safe, uses `@radix-ui/react-slot` for `asChild`):
            - `Sidebar` (`<aside>`, `readonly collapsed?: boolean`, sets `data-collapsed={collapsed ? "true" : undefined}`, `group/sidebar flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground w-64 data-[collapsed=true]:w-[76px]`).
            - `SidebarHeader` (`<div>`, `flex flex-col justify-center border-b border-sidebar-border px-4 py-3 min-h-14 group-data-[collapsed=true]/sidebar:items-center group-data-[collapsed=true]/sidebar:px-2`).
            - `SidebarNav` (`<nav>`, `flex-1 space-y-4 overflow-y-auto p-3`).
            - `SidebarGroup` (`<div>`, `space-y-1`).
            - `SidebarGroupLabel` (`<div>`, `px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground group-data-[collapsed=true]/sidebar:hidden`).
            - `SidebarItem` (`asChild?: boolean`, `active?: boolean`, `disabled?: boolean`, `sidebarItemVariants`): `<button type="button">` or `Slot`, sets `data-active={active ? "true" : undefined}`, `aria-current={active ? "page" : undefined}`, `aria-disabled={disabled ? "true" : undefined}`. Uses `--sidebar*` tokens (`text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground`, active via both `data-[active=true]:` and `aria-[current=page]:` → `bg-primary/10 text-primary dark:bg-primary/18`, matching `design-system.md §3c` 5.59:1 light / 4.57:1 dark over `--sidebar`). Centers icon when collapsed (`group-data-[collapsed=true]/sidebar:justify-center group-data-[collapsed=true]/sidebar:px-0`).
            - `SidebarItemLabel` (`<span className="truncate group-data-[collapsed=true]/sidebar:hidden">`).
            - `SidebarFooter` (`<div>`, `flex items-center gap-2.5 border-t border-sidebar-border p-3 group-data-[collapsed=true]/sidebar:justify-center group-data-[collapsed=true]/sidebar:px-2`).
          - `SidebarTooltip.tsx` (`"use client"`, uses `@radix-ui/react-tooltip`):
            - `SidebarTooltipProvider` (wraps `TooltipPrimitive.Provider` with `delayDuration = 200`).
            - `SidebarTooltipItem` (`readonly collapsed?: boolean`, `readonly tooltip?: React.ReactNode`, `readonly side?: "right" | "left" | "top" | "bottom"`, `readonly children: React.ReactElement`): when `collapsed && tooltip`, wraps `children` in Radix Tooltip (`Trigger asChild` + `Portal` + `Content` with `border-border bg-popover text-popover-foreground shadow-md`); otherwise renders `children` directly.
        - Exports: `Sidebar`, `SidebarHeader`, `SidebarNav`, `SidebarGroup`, `SidebarGroupLabel`, `SidebarItem`, `SidebarItemLabel`, `SidebarFooter`, `SidebarTooltipProvider`, `SidebarTooltipItem`, `sidebarItemVariants`, and all prop interfaces.

2. **AC2 — All interactive controls in `Tabs`, `Pagination`, `SegmentedToggle`, and `Sidebar` honor the pointer-aware hit-target rule (`>=44×44px` touch/mobile, `>=32px` floor desktop, zero overlap).**
   - Uses layout-box `min-h-11 min-w-11` under `max-md:*` and `pointer-coarse:*` with explicit flex/grid gaps — zero negative-inset `::before` halos (per `design-system.md §3b` and `§8`):
     - `TabsTrigger`: `min-h-9 min-w-11 px-3 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11` inside `TabsList` with `gap-1`.
     - `Pagination`: every button composes `@idcr/ui` `Button size="icon"` (`size-9 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11`, i.e., 36×36px desktop / `>=44×44px` touch) inside `<ul className="flex flex-wrap items-center gap-1.5">` (6px gap → 42px desktop / 50px touch pitch, zero overlap).
     - `SegmentedToggleItem`: `h-9` (`default`, 36px) or `h-8` (`sm`, 32px) with `min-w-11 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11` inside `gap-1` container (zero overlap).
     - `SidebarItem`: `min-h-9 min-w-11 px-3 py-2 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11` inside `SidebarGroup` with `space-y-1` (zero overlap).

3. **AC3 — Existing `apps/admin` inline pills (`status-chip.tsx`, `fixed-identity-meta.tsx`, error count pills), avatars (`authors-list-view.tsx`, `author-picker-field.tsx`), tabs (`locale-tabs.tsx`), and desktop sidebar (`shell/sidebar.tsx`) consume the new `@idcr/ui` primitives.**
   - `apps/admin/src/components/content/status-chip.tsx`:
     - `StatusChip` composes `<Badge variant={STATUS_VARIANT[status]} dot className={className}><span>{label}</span></Badge>` (preserving `primitives.test.tsx`'s parent-element and `[aria-hidden='true']` dot assertions).
     - `NeedsReviewChip` composes `<Badge variant="review" className={cn("px-2", className)}>{label}</Badge>`.
     - `MissingEnChip` composes `<Badge variant="warning" className={cn("px-2", className)}>{label}</Badge>`.
     - `ProtectedChip` composes `<Badge variant="neutral" className={cn("gap-1 px-2 text-foreground", className)}>`.
   - `apps/admin/src/components/content/site/fixed-identity-meta.tsx`:
     - Replaces inline `appearsOn` `<span>` pills with `<Badge key={page} variant="neutral">{page}</Badge>`.
   - `apps/admin/src/components/content/locale-tabs.tsx`:
     - Refactors inline `role="tablist"` / `<button role="tab">` to `@idcr/ui` `Tabs`, `TabsList`, `TabsTrigger`, and replaces both inline destructive error-count `<span>` pills with `<Badge variant="destructive" className="min-w-5 justify-center px-1.5 font-semibold">`.
   - `apps/admin/src/components/content/editorial/authors-list-view.tsx` and `apps/admin/src/components/content/editorial/author-picker-field.tsx`:
     - Replaces inline `next/image` + initials fallback `<div>` blocks with `@idcr/ui` `<Avatar size="md" className="border border-border">` + `<AvatarImage>` + `<AvatarFallback aria-hidden="true">{buildPersonInitials(...)}</AvatarFallback>` (removing unused `next/image` imports).
   - `apps/admin/src/components/shell/sidebar.tsx` (and `nav-link.tsx`):
     - Keeps `Sidebar` an `async` RSC, keeps permission filtering in `AppShell`, and keeps `next-intl` `NavLink` app-local (forwarding `...rest` props on `NavLink` while preserving `MobileNav`/`MoreSheet` compatibility).
     - Composes `@idcr/ui` `Sidebar`, `SidebarHeader`, `SidebarNav`, `SidebarGroup`, `SidebarItem asChild`, and `SidebarItemLabel`; upgrades tagline from `text-sidebar-foreground/70` (4.26:1 light — below AA) to `text-muted-foreground` (4.55:1 light / 6.91:1 dark).

4. **AC4 — Browser QA on `previewAdmin` (light + dark, desktop + 375px mobile) verifies sidebar navigation, CMS list status badges, author avatars, and entry editor locale tabs render crisply with WCAG AA contrast (plus `preview` non-regression smoke for `packages/**` dual-app QA).\*\*
   - `previewAdmin` (`idc-redentor-admin`):
     - Desktop (`>= md`, light & dark): sidebar navigation (`Sidebar` container, active item highlight, hover state, tagline contrast), `/content` list status badges (`StatusChip`, `NeedsReviewChip`, `ProtectedChip`), `/content/authors` author avatars (image + initials fallback), and `/content/posts/<id>` (or `/content/sections/<id>`) entry editor `LocaleTabs` + `FixedIdentityMeta` `appearsOn` badges + `AuthorPickerField` avatar.
     - Mobile (`375px`, light & dark): entry editor `LocaleTabs` touch targets (`>=44×44px`, zero overlap), `/content` status badges, `/content/authors` mobile cards with `Avatar` and `StatusChip`.
   - `preview` (`idc-redentor-web`): smoke check verifying public site renders cleanly with zero CSS/bundle regressions from `@idcr/ui` additions (per `yoke.config.json` dual-app `packages/**` QA policy).

5. **AC5 — `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` are green, with a Changesets `minor` for `@idcr/ui`.**
   - Add `.changeset/icr-242-complete-idcr-ui-primitive-catalog.md` with `"@idcr/ui": minor` (6 new public primitives; automatically cascades a patch to `@idcr/web` and `@idcr/admin` per `docs/architecture/versioning.md`).

---

## Files to add or change, and tests

### Production files

**1. `packages/ui` package config, entry, and 6 new primitives:**

- `packages/ui/package.json` — add `@radix-ui/react-avatar@^1.3.4`, `@radix-ui/react-tabs@^1.2.4`, `@radix-ui/react-toggle-group@^1.2.4` to `dependencies`.
- `pnpm-lock.yaml` — regenerated via `pnpm install`.
- `packages/ui/src/components/badge/{Badge.tsx,index.ts}`
- `packages/ui/src/components/avatar/{Avatar.tsx,index.ts}`
- `packages/ui/src/components/tabs/{Tabs.tsx,index.ts}`
- `packages/ui/src/components/pagination/{Pagination.tsx,index.ts}`
- `packages/ui/src/components/segmented-toggle/{SegmentedToggle.tsx,index.ts}`
- `packages/ui/src/components/sidebar/{Sidebar.tsx,SidebarTooltip.tsx,index.ts}`
- `packages/ui/src/index.ts` — re-export all 6 new primitives, their subcomponents, helpers (`badgeVariants`, `avatarVariants`, `getPaginationRange`, `sidebarItemVariants`), and prop types (keeping zero `"use client"` on the barrel).

**2. `apps/admin` adoption:**

- `apps/admin/src/components/content/status-chip.tsx` — compose `@idcr/ui` `Badge` for `StatusChip`, `NeedsReviewChip`, `ProtectedChip`, `MissingEnChip`.
- `apps/admin/src/components/content/site/fixed-identity-meta.tsx` — compose `@idcr/ui` `Badge` (`variant="neutral"`) for `appearsOn` pills.
- `apps/admin/src/components/content/locale-tabs.tsx` — compose `@idcr/ui` `Tabs`/`TabsList`/`TabsTrigger` and `Badge` (`variant="destructive"`) for error-count pills.
- `apps/admin/src/components/content/editorial/authors-list-view.tsx` — compose `@idcr/ui` `Avatar`/`AvatarImage`/`AvatarFallback` (drop `next/image`).
- `apps/admin/src/components/content/editorial/author-picker-field.tsx` — compose `@idcr/ui` `Avatar`/`AvatarImage`/`AvatarFallback` (drop `next/image`).
- `apps/admin/src/components/shell/nav-link.tsx` — forward `...rest` HTML/Link attributes so `SidebarItem asChild` merges cleanly without disturbing `MobileNav` or `MoreSheet`.
- `apps/admin/src/components/shell/sidebar.tsx` — compose `@idcr/ui` `Sidebar`, `SidebarHeader`, `SidebarNav`, `SidebarGroup`, `SidebarItem asChild`, and `SidebarItemLabel`; upgrade tagline contrast to `text-muted-foreground`.

**3. Changeset & documentation:**

- `.changeset/icr-242-complete-idcr-ui-primitive-catalog.md` — `"@idcr/ui": minor`.
- `docs/architecture/design-system.md`
- `docs/architecture/monorepo-packages.md`
- `CLAUDE.md`

### Tests, and how each fails on the old code

- **`packages/ui/src/components/badge/Badge.test.tsx`** — renders all 10 variants (`active`, `occasional`, `inactive`, `gold`, `info`, `warning`, `success`, `review`, `destructive`, `neutral`), asserts semantic token classes (including light/dark WCAG-safe `gold` classes and never `text-destructive`), optional `dot` `[aria-hidden='true']` dot element and matching `bg-*` class, ref forwarding, and `className` merge. _Fails on old code:_ `@idcr/ui` does not export `Badge` or `badgeVariants`.
- **`packages/ui/src/components/avatar/Avatar.test.tsx`** — stubs `globalThis.Image` (`complete = true`, `naturalWidth > 0` for valid URLs and `naturalWidth = 0` for broken URLs, matching `@radix-ui/react-avatar@1.3.4`), asserts `sm`/`md`/`lg` size classes (`size-7`, `size-8`, `size-11`), loaded `<img>` with `alt`, initials fallback when `src` is omitted or fails to load, and accessible token classes (`bg-primary/12`, `text-primary`). _Fails on old code:_ `@idcr/ui` does not export `Avatar`, `AvatarImage`, or `AvatarFallback`.
- **`packages/ui/src/components/tabs/Tabs.test.tsx`** — tests controlled and uncontrolled switching, rendering without `TabsContent`, keyboard navigation (`ArrowRight`/`ArrowLeft`/`Home`/`End`), `disabled` tab skipping, active indicator classes (`data-[state=active]:border-primary`, `data-[state=active]:text-primary`), `badge` count slot rendering, and pointer-aware hit-target classes (`min-h-9`, `min-w-11`, `max-md:min-h-11`, `pointer-coarse:min-h-11`). _Fails on old code:_ `@idcr/ui` does not export `Tabs*`.
- **`packages/ui/src/components/pagination/Pagination.test.tsx`** — tests `getPaginationRange` (<=7 full range, >7 left/right/double ellipsis, edge clamping), `null` return when `totalPages <= 1`, required caller-provided localized `labels` (`aria-label` on `<nav>`, prev/next, numbered page buttons — zero hardcoded English), `aria-current="page"` on active page, disabled prev/next at boundaries, callback (`onPageChange`) and link (`getPageHref`) modes, non-interactive ellipsis (`<span>`, not `<button>`), and pointer-aware hit-target classes (`size-9`, `max-md:min-h-11`, `max-md:min-w-11`, `pointer-coarse:min-h-11`, `pointer-coarse:min-w-11`) with `gap-1.5`. _Fails on old code:_ `@idcr/ui` does not export `Pagination` or `getPaginationRange`.
- **`packages/ui/src/components/segmented-toggle/SegmentedToggle.test.tsx`** — tests `role="radiogroup"` / `role="radio"`, controlled & uncontrolled selection, clicking active item does NOT deselect by default (`allowDeselect = false`) and DOES deselect when `allowDeselect = true`, keyboard navigation (`ArrowRight`/`ArrowLeft`), `disabled` state, active token classes (`data-[state=on]:bg-primary`, `data-[state=on]:text-primary-foreground`), and pointer-aware hit-target classes (`h-9`/`h-8`, `min-w-11`, `max-md:min-h-11`, `pointer-coarse:min-h-11`). _Fails on old code:_ `@idcr/ui` does not export `SegmentedToggle` or `SegmentedToggleItem`.
- **`packages/ui/src/components/sidebar/Sidebar.test.tsx`** — tests expanded and collapsed (`data-collapsed="true"`, `w-[76px]`) states, header/nav/group/group-label/item/item-label/footer composition, `--sidebar*` token classes (`bg-sidebar`, `border-sidebar-border`, `text-sidebar-foreground`), active (`active={true}` -> `aria-current="page"`, `data-active="true"`) and disabled states, `asChild` anchor composition, pointer-aware hit-target classes on `SidebarItem`, and `SidebarTooltipProvider` + `SidebarTooltipItem` rendering Radix tooltip content when `collapsed={true}` and skipping tooltip when `collapsed={false}`. _Fails on old code:_ `@idcr/ui` does not export `Sidebar*`.
- **`packages/ui/src/tokens.test.ts`** (expanded) — adds WCAG AA contrast assertions (`>= 4.5:1`) for the new primitive pairs: `gold` badge (`status-occ-fg` on `gold/0.12` light / `gold` on `gold/0.15` dark over `--card` and `--background`), `neutral` badge (`status-inactive-fg` on `muted`), `destructive` solid badge (`destructive-foreground` on `destructive`), `Avatar` fallback (`primary` on `primary/0.12` over `--card`, `--background`, and `--sidebar`), `Sidebar` active item (`primary` on `primary/0.1` light / `primary/0.18` dark over `--sidebar`), and `Sidebar` tagline (`muted-foreground` on `--sidebar`).
- **`packages/ui/src/design-tokens.test.ts`** (expanded) — raises component count floor from `14` to `20` component directories, verifies `Badge.tsx` (in addition to `Notice.tsx`) never uses raw Tailwind feedback palette classes, and verifies `packages/ui/src/index.ts` and RSC-safe modules (`Badge.tsx`, `Pagination.tsx`, `Sidebar.tsx`) carry no `"use client"` directive. _Fails on old code:_ fewer than 20 component directories and `Badge.tsx`/`Pagination.tsx`/`Sidebar.tsx` do not exist.
- **`apps/admin/src/components/shell/sidebar.test.tsx`** (new) — tests the RSC `apps/admin` `Sidebar` directly (with mocked `next-intl/server` and `NavLink` pathname): verifies `bg-sidebar`/`border-sidebar-border`, tagline uses `text-muted-foreground` (not `text-sidebar-foreground/70`), active item gets `aria-current="page"` and `SidebarItem`'s pointer-aware hit-target classes. _Fails on old code:_ old `sidebar.tsx` used `text-sidebar-foreground/70` and lacked `SidebarItem`'s `max-md:min-h-11` / `pointer-coarse:min-h-11` classes.
- **`apps/admin/src/components/content/editorial/authors-list-view.test.tsx`** (updated) — removes the obsolete `next/image` mock and stubs `globalThis.Image` (`complete = true`, `naturalWidth = 100`) so Radix `AvatarImage` loads and `screen.getAllByAltText("Foto de Ana")` verifies real `AvatarImage` rendering alongside `AvatarFallback` (`"JP"`).
- **`apps/admin/src/components/content/primitives.test.tsx`** (expanded) — retains all existing `StatusChip` / `NeedsReviewChip` / `MissingEnChip` / `LocaleTabs` assertions unchanged and adds a keyboard navigation (`ArrowRight`) test on `LocaleTabs` plus error-count badge assertion (`bg-destructive text-destructive-foreground`). _Fails on old code:_ old hand-rolled `LocaleTabs` had no `ArrowRight` keyboard tab switching.

---

## Assumptions

1. **`fixed-identity-meta.tsx` refers to `apps/admin/src/components/content/site/fixed-identity-meta.tsx`.** Confirmed by repo scan; there is no other `fixed-identity-meta.tsx` in the codebase.
2. **Error count pills in Scope §2 are the two destructive count pills in `apps/admin/src/components/content/locale-tabs.tsx` (lines 59 and 84).** Confirmed by grepping `bg-destructive` across `apps/admin/src/components/`; no other inline error count pills exist.
3. **`Badge` `variant="gold"` uses `--status-occ-fg` in light mode (`bg-gold/12`) and `--gold` in dark mode (`bg-gold/15`) without altering `packages/ui/src/tokens.css`.** Verified by WCAG luminance math (`docs/architecture/design-system.md §3c`): light `--gold` (`35 45% 46%`) is 3.64:1 on `--card` and 3.09:1 on `bg-gold/15` (graphical 3:1 only, fails 4.5:1 text), whereas `--status-occ-fg` (`35 70% 33%`, identical `35°` hue) achieves 4.88:1 on `--card` / 4.68:1 on `--background`, and dark `--gold` achieves 5.07:1 / 5.47:1. Keeping `tokens.css` unchanged preserves `verify-artifacts.mjs` parity with `tasks/specs/design-system/styles.css`.
4. **`Badge` `variant="destructive"` uses solid `bg-destructive text-destructive-foreground`.** Settled by `docs/architecture/design-system.md §3a` ("`--destructive` was designed as a background token (buttons, badge fills)", 4.99:1 light / 9.56:1 dark) and `locale-tabs.tsx`'s existing error-count pill treatment.
5. **`SegmentedToggle` defaults `allowDeselect` to `false`.** View switchers (Calendar/List, Filters) should keep one active selection when the active segment is clicked; Radix `@radix-ui/react-toggle-group` `type="single"` otherwise clears to `""`. Callers that want toggleable deselection can pass `allowDeselect`.
6. **`LocaleSwitcher` (`apps/admin/src/components/shell/locale-switcher.tsx`) stays untouched.** Scope §2 enumerates the four admin adoption targets (`status-chip.tsx`/`fixed-identity-meta.tsx`/error pills, `authors-list-view.tsx`/`author-picker-field.tsx`, `locale-tabs.tsx`, `shell/sidebar.tsx`); `LocaleSwitcher` already uses `@idcr/ui` `Button` with pointer-aware hit targets from `ICR-241`.
7. **`apps/admin` `Sidebar` keeps the expanded desktop layout (`w-64`) while `@idcr/ui` `Sidebar` also ships the collapsible tooltip rail (`collapsed` + `SidebarTooltipProvider`/`SidebarTooltipItem`) ready for upcoming projects.** Settled by Scope §1–2 ("presentation-neutral sidebar shell primitives ... collapsible tooltip rail via `@radix-ui/react-tooltip`" and "Align `apps/admin/src/components/shell/sidebar.tsx` ... keeping permission filtering and `next-intl` routing app-local").
8. **Changeset bump is `minor` for `@idcr/ui`.** Settled by AC5 and `docs/architecture/versioning.md` (`feat`: 6 new exported primitives -> `minor`, automatically cascading a `patch` to `@idcr/web` and `@idcr/admin`).

---

## Documents to update

- `docs/architecture/design-system.md` — update §3c (add the verified `gold` badge contrast note), §4 ("Current reality": all 14 ICR-18 system primitives + 6 companion primitives = 20 primitives shipped in `@idcr/ui`), §5 (mark `Tabs`, `Avatar`, `Badge`, `Pagination`, `SegmentedToggle`, and `Sidebar` as **Shipped in `@idcr/ui` (ICR-242)**), and §6 (note `@radix-ui/react-avatar`, `@radix-ui/react-tabs`, `@radix-ui/react-toggle-group` now installed in `packages/ui`).
- `docs/architecture/monorepo-packages.md` — update §1 `@idcr/ui` surface to list all 20 shared primitives (completing all 14 ICR-18 system primitives) and note which modules remain RSC-safe (`Badge`, `Pagination`, structural `Sidebar` containers) vs. `"use client"`.
- `CLAUDE.md` — update the `packages/ui` parenthetical in the Monorepo layout paragraph (`CLAUDE.md:13`) to include `Badge`, `Avatar`, `Tabs`, `Pagination`, `SegmentedToggle`, and `Sidebar`.

---

## Production steps

### At release time

None.

### Not at release time

None.
