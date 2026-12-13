# @idcr/admin

## 0.7.2

### Patch Changes

- afe6742: Fix Escape in a select or menu inside a dialog closing the dialog and leaving the page unclickable: the Radix overlays in `@idcr/ui` now share one dismissable layer.
- Updated dependencies [afe6742]
  - @idcr/ui@0.6.2

## 0.7.1

### Patch Changes

- Updated dependencies [702183d]
  - @idcr/ui@0.6.1

## 0.7.0

### Minor Changes

- c95370c: Add the PageHeader, EmptyState, Skeleton and Tooltip primitives to `@idcr/ui`, give `Toaster` and
  `Pagination` optional label and link props, and move the admin pages onto them (page titles, empty
  states, loading skeletons, toasts for save, delete, invite and role feedback).

### Patch Changes

- Updated dependencies [c95370c]
  - @idcr/ui@0.6.0

## 0.6.7

### Patch Changes

- 1e14a03: Add named shadow levels (`shadow-card`, `shadow-raised`, `shadow-overlay`), named stacking layers
  (`z-base` to `z-toast`) and motion duration and easing tokens, with matching `ELEVATIONS`, `Z_LAYERS`
  and `MOTION_DURATIONS` exports. The shared base styles now remove CSS animation and transition time
  for visitors whose device asks to reduce motion (loading spinners keep turning), and `cn()` merges
  the new shadow and layer names correctly.
- Updated dependencies [1e14a03]
  - @idcr/ui@0.5.0

## 0.6.6

### Patch Changes

- Updated dependencies [ceb6d44]
  - @idcr/ui@0.4.0

## 0.6.5

### Patch Changes

- 6ad9754: Drop the invalid `fill="currentFill"` from the `Spinner` arc (rendering is unchanged) and move the admin media-picker hint and missing-description badge from raw amber classes to the warning tokens.
- Updated dependencies [6ad9754]
  - @idcr/ui@0.3.1

## 0.6.4

### Patch Changes

- dd37ef4: Promote `Typography`, `Toast` (with `Toaster` and `useToast`), `Spinner`, `Container`, `Divider` and `SectionHeader` from the website into `@idcr/ui`, add the `display` and `small` type variants, and replace every arbitrary 10px and 11px font size with the 11px `text-2xs` step (the admin media-picker badge grows by 1px).
- Updated dependencies [dd37ef4]
  - @idcr/ui@0.3.0

## 0.6.3

### Patch Changes

- Updated dependencies [44da1c2]
  - @idcr/ui@0.2.1

## 0.6.2

### Patch Changes

- Updated dependencies [fa41906]
  - @idcr/ui@0.2.0

## 0.6.1

### Patch Changes

- Updated dependencies [75cadb7]
  - @idcr/ui@0.1.0

## 0.6.0

### Minor Changes

- 61605c1: Complete the shared design tokens and fix dark-mode contrast. `@idcr/ui` now ships the derived
  `--gold` and status tokens, semantic feedback tokens (`info`, `warning`, `success`, `review`, each
  `-fg` / `-bg` / `-border`), dark chart colours, light chart colours that clear 3:1, valid Tailwind v4
  type tokens (no size change) and a lighter dark `--destructive-text`. Both apps scan `@idcr/ui` with
  Tailwind's `@source`. The admin panel's notices, status chips and error text use the new tokens and
  are legible in light and dark mode.

### Patch Changes

- Updated dependencies [61605c1]
  - @idcr/ui@0.0.2

## 0.5.0

### Minor Changes

- 36d0a72: ICR-125: Complete admin PWA shell with maskable and iOS icons, viewport-fit=cover, PII-safe service worker, bilingual offline fallback, and sign-out runtime cache cleanup.

## 0.4.1

### Patch Changes

- 460102f: Upgrade the MongoDB Node driver from 6.21 to 7.9 (ICR-214). No behaviour change: the connection
  options, pool cap and database-name rules are unchanged.

## 0.4.0

### Minor Changes

- 4fb7cf2: Add responsive navigation to the admin panel: a bottom tab bar on mobile and the existing sidebar on desktop, both driven by one permission-filtered nav definition, with active-route indication on both surfaces. Adds a PWA manifest so the panel is installable, and fixes the auth proxy redirecting `/manifest.webmanifest` to the login page.

## 0.3.0

### Minor Changes

- 825a49e: Add the guarded `seed:admin` bootstrap script that provisions the first Admin
  user: seeds the system roles and creates one pending Admin invite in the
  `ministry-admin*` database, behind six guards (wrong-database refusal,
  already-administrable refusal, idempotency, explicit target, human
  confirmation, secret hygiene). `createInvite` now accepts an optional
  `invitedByUserId` so seeded invites carry none.

## 0.2.0

### Minor Changes

- 7f21c75: Admin RBAC: a 15-key permission registry, three seeded system roles (Admin/Leader/Member), per-request server-side permission resolution from Mongo, a `/roles` permission matrix, `/users` invite + role assignment, a transactional last-admin invariant, an append-only RBAC audit log, and bilingual strings for every permission, screen, and denial.

## 0.1.1

### Patch Changes

- Updated dependencies [6b3bfad]
  - @idcr/ui@0.0.1

## 0.1.0

### Minor Changes

- e54b273: Admin auth: Firebase (Google + email/password) sign-in, native session cookie, invite-only provisioning, Resend-branded bilingual invite/reset emails, and a per-user language preference.
