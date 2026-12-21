# @idcr/web

## 1.32.3

### Patch Changes

- 142b22f: Scan only the open overlay in the design-system accessibility check so it stays inside its time budget under load.

## 1.32.2

### Patch Changes

- 877681e: The design-system overlay checks run one test per overlay state, so they no longer time out under load.

## 1.32.1

### Patch Changes

- afe6742: Fix Escape in a select or menu inside a dialog closing the dialog and leaving the page unclickable: the Radix overlays in `@idcr/ui` now share one dismissable layer.
- Updated dependencies [afe6742]
  - @idcr/ui@0.6.2

## 1.32.0

### Minor Changes

- 702183d: Add a live design-system catalog at `/design-system` (hidden on production) with light and dark
  screenshot tests and axe accessibility tests. `@idcr/ui`: Select and DropdownMenu make the page
  behind them inert while open, and the destructive toast description meets contrast.

### Patch Changes

- Updated dependencies [702183d]
  - @idcr/ui@0.6.1

## 1.31.4

### Patch Changes

- c95370c: Add the PageHeader, EmptyState, Skeleton and Tooltip primitives to `@idcr/ui`, give `Toaster` and
  `Pagination` optional label and link props, and move the admin pages onto them (page titles, empty
  states, loading skeletons, toasts for save, delete, invite and role feedback).
- Updated dependencies [c95370c]
  - @idcr/ui@0.6.0

## 1.31.3

### Patch Changes

- 1e14a03: Add named shadow levels (`shadow-card`, `shadow-raised`, `shadow-overlay`), named stacking layers
  (`z-base` to `z-toast`) and motion duration and easing tokens, with matching `ELEVATIONS`, `Z_LAYERS`
  and `MOTION_DURATIONS` exports. The shared base styles now remove CSS animation and transition time
  for visitors whose device asks to reduce motion (loading spinners keep turning), and `cn()` merges
  the new shadow and layer names correctly.
- Updated dependencies [1e14a03]
  - @idcr/ui@0.5.0

## 1.31.2

### Patch Changes

- Updated dependencies [ceb6d44]
  - @idcr/ui@0.4.0

## 1.31.1

### Patch Changes

- Updated dependencies [6ad9754]
  - @idcr/ui@0.3.1

## 1.31.0

### Minor Changes

- dd37ef4: Promote `Typography`, `Toast` (with `Toaster` and `useToast`), `Spinner`, `Container`, `Divider` and `SectionHeader` from the website into `@idcr/ui`, add the `display` and `small` type variants, and replace every arbitrary 10px and 11px font size with the 11px `text-2xs` step (the admin media-picker badge grows by 1px).

### Patch Changes

- Updated dependencies [dd37ef4]
  - @idcr/ui@0.3.0

## 1.30.0

### Minor Changes

- e29685c: Enable system-default dark mode with a localized desktop and mobile `ThemeToggle` and dark-mode navbar logo switching, converge all `apps/web` surfaces and local UI primitives onto semantic `@idcr/ui` design tokens (fixing the vertical `Divider` variant and deleting dead `form.tsx`, `content/`, and `dropdown/` files), and retire `@headlessui/react`, `@heroicons/react`, `sonner`, and orphaned `@radix-ui/react-slot`.

## 1.29.5

### Patch Changes

- 150f326: The erase-on-request script now matches a visitor id typed in any letter case.

## 1.29.4

### Patch Changes

- Updated dependencies [44da1c2]
  - @idcr/ui@0.2.1

## 1.29.3

### Patch Changes

- Updated dependencies [fa41906]
  - @idcr/ui@0.2.0

## 1.29.2

### Patch Changes

- Updated dependencies [75cadb7]
  - @idcr/ui@0.1.0

## 1.29.1

### Patch Changes

- Updated dependencies [61605c1]
  - @idcr/ui@0.0.2

## 1.29.0

### Minor Changes

- 2290811: ICR-41: harden JSON-LD structured data with ISO-8601 -03:00 Event startDate and derived byDay, XSS-safe `<JsonLd />` rendering on blog and sermon pages, localized publisher name and `LOGO.default` consistency, and `BreadcrumbList` JSON-LD across all nested routes.

## 1.28.0

### Minor Changes

- 845f7b1: ICR-22: Add web app manifest (`/manifest.webmanifest`), branded PWA/iOS icon set, locale proxy bypass for `.webmanifest` assets, and viewport/Apple web app metadata.

## 1.27.7

### Patch Changes

- ac1b06a: Report a contact-form notification the email provider rejects as a failed send, and log the
  provider's error name and message.

## 1.27.6

### Patch Changes

- 460102f: Upgrade the MongoDB Node driver from 6.21 to 7.9 (ICR-214). No behaviour change: the connection
  options, pool cap and database-name rules are unchanged.

## 1.27.5

### Patch Changes

- 94074d0: Cap the MongoDB connection pool (10 per instance) and release idle connections after 60s.

## 1.27.4

### Patch Changes

- 58aa567: Refresh `sitemap.xml` hourly instead of only on deploy. `sitemap.ts` uses no
  Request-time API, so Next.js cached it at build time — unlike every page, which
  is forced dynamic by `shouldUseDraftMode()`. Content published after a deploy
  never reached the sitemap: verified in production on 2026-07-29, where the live
  sitemap was still the 2026-07-17 build and omitted two sermons published on
  2026-07-19. Adding `export const revalidate = 3600` opts the route out of
  build-time-only caching without depending on the Contentful publish webhook.

## 1.27.3

### Patch Changes

- 182bfd5: Trace `playwright-core`'s `browsers.json` into the sermon-PDF cron function so production renders
  instead of retrying forever, guard it in CI, and resolve the MongoDB database name from
  `MONGODB_URI` with a fail-closed allowlist instead of a hardcoded literal.

## 1.27.2

### Patch Changes

- Updated dependencies [6b3bfad]
  - @idcr/ui@0.0.1
