# @idcr/ui

## 0.6.2

### Patch Changes

- afe6742: Fix Escape in a select or menu inside a dialog closing the dialog and leaving the page unclickable: the Radix overlays in `@idcr/ui` now share one dismissable layer.

## 0.6.1

### Patch Changes

- 702183d: Add a live design-system catalog at `/design-system` (hidden on production) with light and dark
  screenshot tests and axe accessibility tests. `@idcr/ui`: Select and DropdownMenu make the page
  behind them inert while open, and the destructive toast description meets contrast.

## 0.6.0

### Minor Changes

- c95370c: Add the PageHeader, EmptyState, Skeleton and Tooltip primitives to `@idcr/ui`, give `Toaster` and
  `Pagination` optional label and link props, and move the admin pages onto them (page titles, empty
  states, loading skeletons, toasts for save, delete, invite and role feedback).

## 0.5.0

### Minor Changes

- 1e14a03: Add named shadow levels (`shadow-card`, `shadow-raised`, `shadow-overlay`), named stacking layers
  (`z-base` to `z-toast`) and motion duration and easing tokens, with matching `ELEVATIONS`, `Z_LAYERS`
  and `MOTION_DURATIONS` exports. The shared base styles now remove CSS animation and transition time
  for visitors whose device asks to reduce motion (loading spinners keep turning), and `cn()` merges
  the new shadow and layer names correctly.

## 0.4.0

### Minor Changes

- ceb6d44: Share one app setup from `@idcr/ui`: the Outfit and Playfair Display font definitions
  (`@idcr/ui/fonts`), `ThemeProvider` and `ThemeToggle` (`@idcr/ui/theme`) and the base stylesheet
  (`@idcr/ui/base.css`). Both apps use them, so nothing a visitor or a minister sees changes.

## 0.3.1

### Patch Changes

- 6ad9754: Drop the invalid `fill="currentFill"` from the `Spinner` arc (rendering is unchanged) and move the admin media-picker hint and missing-description badge from raw amber classes to the warning tokens.

## 0.3.0

### Minor Changes

- dd37ef4: Promote `Typography`, `Toast` (with `Toaster` and `useToast`), `Spinner`, `Container`, `Divider` and `SectionHeader` from the website into `@idcr/ui`, add the `display` and `small` type variants, and replace every arbitrary 10px and 11px font size with the 11px `text-2xs` step (the admin media-picker badge grows by 1px).

## 0.2.1

### Patch Changes

- 44da1c2: Export RSC-safe `BRAND_COLORS`, `BRAND_COLOR_CSS_VARS`, and `BRAND_FONTS` from `@idcr/ui` (verified against `:root` in `tokens.css`), and align web/admin email templates plus sermon PDF and featured-card generators to the shared brand tokens with WCAG AA contrast (ICR-243).

## 0.2.0

### Minor Changes

- fa41906: Complete the `@idcr/ui` shared primitive catalog with `Badge`, `Avatar`, `Tabs`, `Pagination`, `SegmentedToggle`, and `Sidebar` (plus collapsible tooltip rail) and adopt them across `apps/admin` status/meta/error pills, author avatars, entry-editor locale tabs, and desktop sidebar navigation.

## 0.1.0

### Minor Changes

- 75cadb7: Add the 14 core shared UI primitives (`Button`, `Input`, `Textarea`, `Label`, `Checkbox`, `Select`, `Field`, `Dialog`, `ConfirmDialog`, `DropdownMenu`, `ActionMenu`, `Card`, `Table`, `Notice`) to `@idcr/ui` with folder+barrel layout, semantic tokens, pointer-aware hit targets, and unit test coverage, and migrate `apps/admin` and duplicated `apps/web` primitives to consume them.

## 0.0.2

### Patch Changes

- 61605c1: Complete the shared design tokens and fix dark-mode contrast. `@idcr/ui` now ships the derived
  `--gold` and status tokens, semantic feedback tokens (`info`, `warning`, `success`, `review`, each
  `-fg` / `-bg` / `-border`), dark chart colours, light chart colours that clear 3:1, valid Tailwind v4
  type tokens (no size change) and a lighter dark `--destructive-text`. Both apps scan `@idcr/ui` with
  Tailwind's `@source`. The admin panel's notices, status chips and error text use the new tokens and
  are legible in light and dark mode.

## 0.0.1

### Patch Changes

- 6b3bfad: Fix `--destructive`'s WCAG AA contrast: darken the light button pair (was 3.59:1) and add a
  dedicated `--destructive-text` token, safe as small foreground text in both themes (field errors,
  destructive menu items), since `--destructive` itself was designed as a background-only token.
