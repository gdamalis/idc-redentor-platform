# ICR-254 Website 404 & global-error theme before first paint

Ticket: [ICR-254](https://linear.app/divinelab/issue/ICR-254). Fix (`@idcr/web`, QA `standard`).

## Root cause (verified in Next.js 16.4.5 and live on staging)

`apps/web/src/app/layout.tsx` is a bare passthrough (`return children`), while
`apps/web/src/app/[locale]/layout.tsx`, `apps/web/src/app/not-found.tsx`, and
`apps/web/src/app/global-error.tsx` each own `<html>`, `<body>`, and `<ThemeProvider>`.

- Multi-segment unknown URLs (for example `/es-AR/no/such/page`) match Next.js's built-in
  `/_not-found` route (`x-matched-path: /_not-found`), which renders `app/not-found.tsx` cleanly via
  Fizz SSR and already includes `next-themes`'s synchronous inline `<script>` in the initial HTML
  (though `app/not-found.tsx:15` currently hardcodes `lang={routing.defaultLocale}` instead of
  `lang={locale}`).
- Single-segment unknown URLs (for example `/es-AR/no-such-page` and `/en-US/no-such-page`) match
  `apps/web/src/app/[locale]/[topic]/page.tsx` (`x-matched-path: /[locale]/[topic]`), which calls
  `notFound()` outside `<Suspense>` so HTTP status stays `404`.
- In Next.js `16.4.5` (`next/dist/server/app-render/app-render.js:1286-1356, 2483-2650`), **any**
  `notFound()` or unhandled layout error thrown before Fizz SSR flushes aborts Fizz and falls back
  to `ErrorApp`, emitting the minimal recovery shell
  `<!DOCTYPE html><html id="__next_error__"><head>…</head><body>…Flight payload…</body></html>`
  with no user JSX, no `<link rel="stylesheet">`, and no `next-themes` pre-hydration `<script>`
  (confirmed live on `https://staging.idcredentor.org/es-AR/no-such-page`). Wrapping `notFound()` in
  `<Suspense>` is ruled out because Next.js streams HTTP `200` once a shell flushes
  (`next/dist/docs/01-app/03-api-reference/04-functions/not-found.md`).
- When JS loads on `<html id="__next_error__">`, `next/dist/client/app-index.js:277` calls
  `createRoot(document).render(...)` and mounts `app/not-found.tsx` (for `notFound()`) or
  `app/global-error.tsx` (for a `LocaleLayout` crash). Client-mounted `<script>` tags inside
  `ThemeProvider` do not execute before paint, so `.dark` waits for `useEffect`, causing a white
  flash.

### Solution

Add a tiny Client Component `ThemeHeadBridge` (`apps/web/src/app/theme-head-bridge.tsx`) and mount
it in `apps/web/src/app/layout.tsx` before `{children}`:

- `ThemeHeadBridge` calls Next.js's `useServerInsertedHTML` hook once per request (guarded by a
  `useRef(false)` so subsequent stream chunks return `null`) and returns
  `<ThemeProvider>{null}</ThemeProvider>` imported from `@idcr/ui/theme` — reusing the shared
  `ThemeProvider` with zero duplicated theme script and zero direct `next-themes` import.
- Because `renderToStream` creates one `ServerInsertedHTMLProvider` / `renderServerInsertedHTML`
  pair per request (`app-render.js:2002`) and passes it to the `ErrorApp` recovery stream's
  `continueFizzStream` → `createHeadInsertionTransformStream` pass (`app-render.js:2573, 2634`;
  `node-web-streams-helper.js:419-458, 779`), registering in `app/layout.tsx` (above
  `[locale]/layout.tsx`) injects `ThemeProvider`'s exact synchronous inline `<script>` immediately
  before `</head>` in `<html id="__next_error__">` for **both** `notFound()` (404) and
  `LocaleLayout` runtime crashes (500 → `global-error.tsx`).
- The inline `<script>` executes synchronously during `<head>` parsing — before `<body>`, before
  `DOMContentLoaded`, and before first paint — applying both `class="dark" | "light"` and
  `style="color-scheme: dark | light"` to `document.documentElement` (preventing a white canvas
  even before CSS loads).
- When `createRoot(document).render(...)` recovers `<html id="__next_error__">`, React 19's
  `clearContainerSparingly` + `resolveSingletonInstance("html")` reuses `document.documentElement`
  without stripping its `class` or `style` attributes, and neither `not-found.tsx` nor
  `global-error.tsx` passes `className`/`style` on `<html>`, so the theme stays intact seamlessly
  through hydration.
- Also fix `apps/web/src/app/not-found.tsx:15` from `lang={routing.defaultLocale}` to
  `lang={locale}` (matching `apps/admin/src/app/not-found.tsx:14`) so English 404 responses carry
  `lang="en-US"`.

## Reading of the acceptance criteria

1. **AC 1 — System dark mode, no saved choice, missing website page (404):**
   Loading `/es-AR/no-such-page` and `/en-US/no-such-page` (single-segment `[locale]/[topic]` →
   `notFound()`) as well as `/es-AR/no/such/page` and `/en-US/no/such/page` (`/_not-found`) with
   `prefers-color-scheme: dark` and no `localStorage.theme` returns HTTP `404` and has `dark` on
   `document.documentElement.className` plus `color-scheme: dark` at `DOMContentLoaded` and before
   the first animation frame, on desktop and mobile viewports, with zero light frame.
2. **AC 2 — Saved theme overrides device preference on the 404 page:**
   On the same missing website routes, with `localStorage.theme === "dark"` and device
   `prefers-color-scheme: light`, `html` has `dark` and `color-scheme: dark` before first paint;
   with `localStorage.theme === "light"` and device `prefers-color-scheme: dark`, `html` has
   `light` (not `dark`) and `color-scheme: light` before first paint.
3. **AC 3 — Website global error page (`apps/web/src/app/global-error.tsx`):**
   When `LocaleLayout` throws during SSR (triggering HTTP `500` `<html id="__next_error__">` →
   `apps/web/src/app/global-error.tsx`), the exact same `ThemeHeadBridge` injection runs in `<head>`
   before first paint for all three states (device dark / saved dark / saved light), and
   `GlobalError` preserves `document.documentElement`'s `class` and `style` on mount without
   hydration warnings. Verified end-to-end against a real local production build started with blank
   `MONGODB_URI` (causing `LocaleLayout`'s `requireContentDb()` to throw and render
   `global-error.tsx` in Chromium — no test crash route shipped to staging/prod), plus unit tests
   and live staging confirmation of the shared `<html id="__next_error__">` recovery shell.
4. **AC 4 — Existing pages unchanged, zero hydration warnings:**
   `/es-AR`, `/en-US`, content pages, `/design-system`, and `apps/admin` (`apps/admin` and
   `packages/ui` are untouched) continue to apply theme before hydration with zero hydration
   warnings and zero visual regressions. `apps/web/src/design-tokens.test.ts` invariants stay green
   (no direct `next-themes` import in `apps/web/src`).
5. **AC 5 — Regression test fails on old code and passes with fix:**
   - Vitest unit tests (`theme-head-bridge.test.tsx`, `not-found.test.tsx`) fail on `main` (red
     proof via `pnpm test:local`) and pass with the fix.
   - Playwright E2E spec (`apps/web/e2e/public/not-found-theme.spec.ts`, project `e2ePublic`) checks
     HTTP `404`, `html.className`, `color-scheme`, and `MutationObserver` class history before first
     paint across both locales, desktop + mobile viewports, and all three theme states; fails on
     unpatched code (`__next_error__` has empty `html.className` at `DOMContentLoaded`) and passes
     with the fix.

## Files and tests

| File                                                   | Change                                                                                                                                                                                                                                                                                                                                              | How the test fails on the old code                                                                                                                                |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/app/theme-head-bridge.tsx`               | New `"use client"` component calling `useServerInsertedHTML` once per request to return `<ThemeProvider>{null}</ThemeProvider>` from `@idcr/ui/theme`                                                                                                                                                                                               | —                                                                                                                                                                 |
| `apps/web/src/app/layout.tsx`                          | Mount `<ThemeHeadBridge />` before `{children}` inside `RootLayout`                                                                                                                                                                                                                                                                                 | —                                                                                                                                                                 |
| `apps/web/src/app/not-found.tsx`                       | Set `<html lang={locale} suppressHydrationWarning>` and remove unused `routing` import                                                                                                                                                                                                                                                              | —                                                                                                                                                                 |
| `apps/web/src/app/theme-head-bridge.test.tsx`          | Unit tests: `RootLayout` mounts `ThemeHeadBridge` and registers `useServerInsertedHTML`; callback returns real `next-themes` `<script>` once (second call `null`); executing the emitted `<script>` handles OS dark, saved dark on OS light, and saved light on OS dark                                                                             | On `main`, `RootLayout` is `return children` and never calls `useServerInsertedHTML` (and module does not exist)                                                  |
| `apps/web/src/app/not-found.test.tsx`                  | Unit test: `NotFound` renders `<html lang="en-US">` for `en-US` and `<html lang="es-AR">` for `es-AR`, wrapping body in `@idcr/ui/theme` `ThemeProvider`                                                                                                                                                                                            | On `main`, `NotFound` hardcodes `lang="es-AR"` (`routing.defaultLocale`) when `getLocale()` returns `"en-US"`                                                     |
| `apps/web/src/app/global-error.test.tsx`               | Unit test: `GlobalError` renders `<html lang="es-AR">` with no `className`/`style` prop (preserving pre-paint theme on `documentElement`), wraps in `ThemeProvider`, captures Sentry exception, wires `reset`                                                                                                                                       | Covers AC 3 invariants alongside `theme-head-bridge.test.tsx`                                                                                                     |
| `apps/web/e2e/public/not-found-theme.spec.ts`          | Playwright E2E spec (`e2ePublic`): checks HTTP `404`, pre-paint `html.className` + `color-scheme` + zero-flash `MutationObserver` history on `/es-AR/no-such-page`, `/en-US/no-such-page`, `/es-AR/no/such/page`, `/en-US/no/such/page` across OS dark, saved dark (OS light), saved light (OS dark), desktop + mobile, and zero hydration warnings | On unpatched staging/build, `/es-AR/no-such-page` and `/en-US/no-such-page` serve `<html id="__next_error__">` with `html.className === ""` at `DOMContentLoaded` |
| `docs/architecture/code-patterns-and-conventions.md`   | Update §5.3 note: `app/layout.tsx` still renders no `<html>`/`<body>` but mounts `ThemeHeadBridge` so Next.js `__next_error__` recovery shells inherit the pre-hydration theme script                                                                                                                                                               | Doc update (no automated test)                                                                                                                                    |
| `.changeset/icr-254-error-shell-theme-before-paint.md` | Patch changeset for `"@idcr/web": patch` (`fix` → `patch` per `docs/architecture/versioning.md`)                                                                                                                                                                                                                                                    | —                                                                                                                                                                 |

## Assumptions

- **No production probe for baseline confirmation:** The ticket Context notes that production was
  never baselined on the pre-ICR-248 build. Autonomous agents never probe production hosts
  (`yoke.config.json` `productionHostDeny`); git history and Next.js 16.4.5's `app-render.js`
  confirm the route structure (`[locale]/[topic]/page.tsx` calling `notFound()`) predates ICR-248
  and always serves `<html id="__next_error__">` without `ThemeProvider`. Source: `yoke.config.json`
  and `apps/web/src/app/[locale]/[topic]/page.tsx`.
- **Reusing `ThemeProvider` via `useServerInsertedHTML` satisfies "no second theme script":**
  `ThemeHeadBridge` renders `<ThemeProvider>{null}</ThemeProvider>` from `@idcr/ui/theme` rather
  than hand-writing or copying `next-themes`'s inline script. On normal pages, both the `<head>`
  inserted script and `LocaleLayout`'s body `<ThemeProvider>` emit `next-themes`'s identical
  idempotent script; keeping `ThemeProvider` in `LocaleLayout` is required so React context
  (`useTheme()` / `ThemeToggle`) remains mounted. Source: ticket Approach and
  `apps/web/src/design-tokens.test.ts:171-225`.
- **AC 3 live browser verification uses a local production build with blank `MONGODB_URI`:**
  Staging has a working `MONGODB_URI` and deliberately exposes no crash route (shipping a crash
  endpoint to staging/production is unsafe and out of scope). Starting the real `apps/web`
  production build locally with `MONGODB_URI=""` causes `LocaleLayout` (`requireContentDb()`) to
  throw deterministically and serve HTTP `500` `<html id="__next_error__">` → `global-error.tsx`,
  proving AC 3 end-to-end in Chromium. Post-merge staging QA verifies AC 1, AC 2, AC 4, AC 5 live
  on `staging.idcredentor.org` (confirming `<html id="__next_error__">` carries the `<head>` script)
  and relies on the local production-build E2E + unit tests for AC 3. Source: `CLAUDE.md` § Cloud
  and fresh-checkout setup, `apps/web/lib/content/db.ts`, and `docs/product/owner-brief.md`
  (ICR-26 / ICR-240 / ICR-250 non-prod verification precedent).
- **`packages/ui` and `apps/admin` stay untouched:** Putting `ThemeHeadBridge` in `apps/web` keeps
  `packages/ui` free of `next/navigation` server-insertion coupling and respects ticket Scope
  ("Out: the admin 404"). Source: ticket Scope and `yoke.config.json` `qa.apps`.
- **Changeset is `@idcr/web: patch`:** Per `docs/architecture/versioning.md`, a `fix` in `apps/web`
  carries a `patch` changeset for `@idcr/web`.
- **Stray observations out of scope:** `blog/[slug]/page.tsx` and `predicas/[slug]/page.tsx` still
  soft-fail at HTTP 200 (tracked separately in ICR-32); untouched here.

## Documents to update

- `docs/architecture/code-patterns-and-conventions.md` (§5.3 Layout composition — update the claim
  that `app/layout.tsx` is bare `return children` to note `ThemeHeadBridge` for `__next_error__`
  recovery shells). No other architecture or product doc goes stale.

## Production steps

### At release time

None.

### Not at release time

None.
