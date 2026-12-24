# ICR-254 Implementation Plan

Spec: `tasks/specs/ICR-254-error-shell-theme-before-paint.md`. Four checkpoints, then the
verification and QA gates.

## Checkpoint 1: Root-layout `ThemeHeadBridge` + `not-found.tsx` locale fix, TDD (AC 1, 2, 3, 4)

**Files touched**

- `apps/web/src/app/theme-head-bridge.test.tsx` (write first)
- `apps/web/src/app/not-found.test.tsx` (write first)
- `apps/web/src/app/global-error.test.tsx` (write first)
- `apps/web/src/app/theme-head-bridge.tsx` (new)
- `apps/web/src/app/layout.tsx` (edit)
- `apps/web/src/app/not-found.tsx` (edit)

**Steps**

1. Write `apps/web/src/app/theme-head-bridge.test.tsx`, `apps/web/src/app/not-found.test.tsx`, and
   `apps/web/src/app/global-error.test.tsx`:
   - `theme-head-bridge.test.tsx`: mock `next/navigation`'s `useServerInsertedHTML` to capture
     registered callbacks; assert rendering `<RootLayout><div /></RootLayout>` registers a callback;
     render the callback's returned element using `renderToStaticMarkup` from `react-dom/server`
     against the real `@idcr/ui/theme` `ThemeProvider` and verify it emits a `<script>` tag once
     (second invocation returns `null`); execute the emitted inline script against jsdom's
     `document.documentElement` for all 3 combinations:
     1. OS dark + no `localStorage.theme` → `dark` class + `colorScheme === "dark"`;
     2. OS light + `localStorage.theme = "dark"` → `dark` class + `colorScheme === "dark"`;
     3. OS dark + `localStorage.theme = "light"` → `light` class (no `dark`) +
        `colorScheme === "light"`.
   - `not-found.test.tsx`: mock `next-intl/server` (`getLocale`, `getTranslations`) and verify
     `NotFound()` emits `<html lang="en-US">` when `getLocale()` resolves `"en-US"` and
     `<html lang="es-AR">` when `"es-AR"`.
   - `global-error.test.tsx`: verify `GlobalError` renders `<html lang="es-AR">` with no
     `className` or `style` prop (so pre-paint theme on `document.documentElement` is never
     clobbered), wraps content in `@idcr/ui/theme` `ThemeProvider`, reports via
     `Sentry.captureException`, and wires the retry button to `reset`.
2. Run `pnpm --filter @idcr/web exec vitest run src/app/theme-head-bridge.test.tsx src/app/not-found.test.tsx src/app/global-error.test.tsx`
   and confirm `theme-head-bridge.test.tsx` and `not-found.test.tsx` fail on the untouched code
   (red proof).
3. Create `apps/web/src/app/theme-head-bridge.tsx` (`"use client"`, imports `ThemeProvider` from
   `@idcr/ui/theme` and `useServerInsertedHTML` from `next/navigation`, uses `useRef(false)` to
   return `<ThemeProvider>{null}</ThemeProvider>` once per request).
4. Update `apps/web/src/app/layout.tsx` to render `<><ThemeHeadBridge />{children}</>`.
5. Update `apps/web/src/app/not-found.tsx` line 15 to `<html lang={locale} suppressHydrationWarning>`
   and remove the unused `routing` import.

**Verification**

- `pnpm --filter @idcr/web exec vitest run src/app/theme-head-bridge.test.tsx src/app/not-found.test.tsx src/app/global-error.test.tsx src/design-tokens.test.ts`
  all pass.
- `pnpm --filter @idcr/web type-check` and `pnpm --filter @idcr/web lint` pass.

**Commit:** `fix(ICR-254): inject ThemeProvider script into error-shell head via root layout`

## Checkpoint 2: Playwright E2E spec for pre-paint 404 theme (AC 1, 2, 4, 5) + local prod-build verification of 404 and `global-error.tsx` (AC 3)

**Files touched**

- `apps/web/e2e/public/not-found-theme.spec.ts` (new)

**Steps**

1. Add `apps/web/e2e/public/not-found-theme.spec.ts` (matched by `e2ePublic` in
   `apps/web/playwright.config.ts`) testing:
   - Single-segment unknown routes (`/es-AR/no-such-page`, `/en-US/no-such-page`) and
     multi-segment unknown routes (`/es-AR/no/such/page`, `/en-US/no/such/page`).
   - HTTP status === `404`.
   - `MutationObserver` on `document.documentElement` (`attributes: ["class"]`) + `DOMContentLoaded`
     snapshot + first `requestAnimationFrame` snapshot proving zero empty/wrong-theme frames:
     1. Device `colorScheme: "dark"`, no saved choice → `dark` class + `colorScheme === "dark"`.
     2. Device `colorScheme: "light"`, pre-seeded `localStorage.theme = "dark"` (via Playwright
        context `storageState`) → `dark` class + `colorScheme === "dark"`.
     3. Device `colorScheme: "dark"`, pre-seeded `localStorage.theme = "light"` (via Playwright
        context `storageState`) → `light` class (not `dark`) + `colorScheme === "light"`.
   - Desktop (`1280×720`) and mobile (`390×844`) viewports.
   - Zero console hydration warnings and matching `document.documentElement.lang` (`es-AR` /
     `en-US`) after hydration.
2. Confirm red behaviour of the new E2E spec against unpatched `https://staging.idcredentor.org`
   (`BASE_URL=https://staging.idcredentor.org pnpm --filter @idcr/web exec playwright test e2e/public/not-found-theme.spec.ts --project=e2ePublic`):
   `/es-AR/no-such-page` and `/en-US/no-such-page` must fail with empty `html.className` at
   `DOMContentLoaded`.
3. Build `@idcr/web` (`pnpm --filter @idcr/web build`) and start a local production server on a
   scratch port with blank `MONGODB_URI=""` (`PORT=3154 MONGODB_URI="" pnpm --filter @idcr/web start`):
   - Verify **AC 3 (`global-error.tsx`)** live in Chromium + raw HTTP response:
     - `curl -sS -i http://localhost:3154/es-AR` returns HTTP `500` with `<html id="__next_error__">`
       containing `ThemeProvider`'s inline `<script>` inside `<head>` before `</head>`.
     - Run a Playwright verification against `http://localhost:3154/es-AR` confirming
       `"Algo salió mal"` mounts (`global-error.tsx`), zero hydration warnings, and all three
       states (OS dark / saved dark on OS light / saved light on OS dark) have the right `html`
       class and `color-scheme` at `DOMContentLoaded` and first frame.
   - Verify `/es-AR/no/such/page`, `/en-US/no/such/page`, and `/design-system` locally as well
     (HTTP `404` / `200`, pre-paint theme, zero hydration warnings).
   - Stop the local server cleanly after verification.

**Verification**

- `pnpm --filter @idcr/web type-check` and `pnpm --filter @idcr/web lint` pass.
- Local production-build checks confirm `<script>` in `<head>` of `<html id="__next_error__">` for
  HTTP 500 (`global-error.tsx`) and pre-paint theme in Chromium across all 3 theme states.

**Commit:** `test(ICR-254): add pre-paint 404 theme E2E spec`

## Checkpoint 3: Documentation update and changeset (before first gate)

**Files touched**

- `docs/architecture/code-patterns-and-conventions.md` (§5.3)
- `.changeset/icr-254-error-shell-theme-before-paint.md` (new)

**Steps**

1. Update `docs/architecture/code-patterns-and-conventions.md` §5.3 to note that `app/layout.tsx`
   renders no `<html>`/`<body>` but mounts `ThemeHeadBridge` (`useServerInsertedHTML` +
   `@idcr/ui/theme` `ThemeProvider`) so Next.js 16 `<html id="__next_error__">` recovery shells
   (from `notFound()` and root layout errors) execute the pre-hydration theme script before first
   paint.
2. Add `.changeset/icr-254-error-shell-theme-before-paint.md` with:

   ```markdown
   ---
   "@idcr/web": patch
   ---

   ICR-254: apply pre-paint theme script in website 404 and global-error recovery shells
   ```

3. Run `pnpm exec prettier --check` on all touched files.

**Verification**

- `pnpm exec prettier --check` green on all touched files.

**Commit:** `docs(ICR-254): document error-shell theme bridge and add web patch changeset`

## Checkpoint 4: Lesson entry and full local verification stack (before first gate)

**Files touched**

- `<mainRepoRoot>/tasks/lessons.md` (gitignored — never committed)

**Steps**

1. Record the lesson learned from this ticket (or explicitly note nothing learned) in
   `<mainRepoRoot>/tasks/lessons.md` (canon rule 15; path is gitignored so never staged or
   committed).
2. Run the full local verification stack inside the worktree:
   - `pnpm type-check`
   - `pnpm lint`
   - `pnpm test:local`
   - `pnpm build:local`

**Verification**

- All four commands pass with zero errors, zero hydration regressions, and `git status` clean in
  both the worktree and `<mainRepoRoot>`.

**Commit:** none (verification & gitignored lesson checkpoint; commits landed in Checkpoints 1–3).
