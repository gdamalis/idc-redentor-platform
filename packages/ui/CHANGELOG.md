# @idcr/ui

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
