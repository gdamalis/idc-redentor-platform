# ICR-251 Live design-system catalog page with light/dark screenshot and accessibility tests

Ticket: [ICR-251](https://linear.app/divinelab/issue/ICR-251). Feature, QA standard, apps `web` +
`ui`. Touches sensitive paths (`apps/web/src/proxy.ts`, `package.json`, `apps/web/package.json`,
`pnpm-lock.yaml`, `.github/**`), so the risk tier is high. The owner's planning answer of 2026-12-12
(owner brief pending entry) is binding and quoted as "OA":

- OA 1: the catalog lives in `apps/web` and returns 404 when `VERCEL_ENV` is `production`.
- OA 2: screenshot baselines are generated and compared inside the official Playwright Docker image,
  through one documented local command; CI uses the same image.
- OA 3: the 14 static HTML mock-ups stay in place, marked historical by a README note.
- OA 4: screenshot and axe tests run against a local build in CI, with no sign-in and no secrets.

New dependencies, checked against the registries on 2026-12-12:

- `@axe-core/playwright@4.14.1` (latest; depends on `axe-core ~4.14.1`; peer `playwright-core >= 1.0.0`,
  so it works with the repo's `@playwright/test 1.61.0`). Exact-pinned devDependency of `@idcr/web`.
- Docker image `mcr.microsoft.com/playwright:v1.61.0-noble` (tag exists on MCR; multi-arch, so the
  command forces `--platform linux/amd64` and every machine renders with the same Chromium build).
  The tag is derived from the root `@playwright/test` pin in code, never typed by hand.
- `toHaveScreenshot` (Playwright 1.61): defaults `animations: "disabled"` (finite animations
  fast-forwarded, infinite ones reset), `caret: "hide"`, `scale: "css"`; waits for two identical
  consecutive captures; `snapshotPathTemplate` and `updateSnapshots` are config keys.

## Reading of the acceptance criteria

1. **Every `@idcr/ui` export in its main variants and states, light and dark, with a completeness
   test.** A new route `/design-system` in `apps/web` renders one `<section data-catalog-section="<id>">`
   per entry of a typed registry (`CATALOG_SECTIONS`). Each entry names the runtime exports it
   demonstrates. Runtime exports with nothing to draw are listed once in `NON_VISUAL_EXPORTS` with a
   one-line reason. A Vitest test fails when `Object.keys(await import("@idcr/ui"))` (and
   `@idcr/ui/theme`) is not exactly the union of the registry's exports and `NON_VISUAL_EXPORTS`, so a
   new export with no section, or a stale name, turns the suite red. The page header carries the
   shared `ThemeToggle` (the light/dark switch); the tests force the theme through the emulated colour
   scheme, which `ThemeProvider`'s `system` default follows. States shown statically: every variant
   and size, disabled, error (`aria-invalid`, `Field` error text, `Notice` destructive), loading
   (`ConfirmDialog isPending`, `Spinner`, `Skeleton`), empty (`EmptyState`, empty `Table` body). Hover
   is not static and is out; keyboard focus is shown by one screenshot that tabs to a button.
   Overlays (Select, Dialog, ConfirmDialog, DropdownMenu, ActionMenu, Tooltip, Toast) render their
   trigger on the page and are opened by the tests, one state per screenshot.
2. **Not reachable on production.** `isDesignSystemCatalogEnabled(env)` returns false when
   `VERCEL_ENV === "production"` or `VERCEL_TARGET_ENV === "production"`, true otherwise (preview,
   staging, local). The catalog layout calls `notFound()` when it is false, at request time
   (`dynamic = "force-dynamic"`), so a request answers HTTP 404 with the site's normal not-found page.
   Proven twice: a unit test over the env matrix (production, preview, staging = `VERCEL_ENV=preview`
   - `VERCEL_TARGET_ENV=staging`, local = unset), and a Playwright request test against the same local
     build started with `VERCEL_ENV=production`, which must answer 404 for `/design-system`.
3. **Screenshots at desktop and mobile, light and dark; a one-class change fails them.** A separate
   Playwright config (`playwright.design-system.config.ts`) with two Chromium projects: `ds-desktop`
   (1440×900) and `ds-mobile` (375×812, `isMobile`, `hasTouch`, so the coarse-pointer hit targets
   apply). Each theme takes one element screenshot per catalog section, one viewport screenshot per
   open overlay, and the focus screenshot. Baselines are committed under
   `apps/web/e2e/design-system/__screenshots__/<project>/`. Red proof during implementation: change
   one class in one primitive (for example `Badge`'s default background), run the check, record the
   failing section, revert, run green. The proof goes in the PR body.
4. **axe, both themes, zero serious or critical, local and CI.** `@axe-core/playwright` scans the
   catalog page and every open overlay state in both themes at both widths, with the WCAG 2.0/2.1/2.2
   A and AA tags. The test fails on any violation whose impact is `serious` or `critical`. No rule is
   disabled and no element is excluded. A violation found in a primitive is fixed in the primitive in
   this ticket (with its unit test), not hidden. Local: the check runs inside `pnpm build:local`.
   CI: a new path-scoped workflow runs the same command.
5. **Docs.** `docs/architecture/design-system.md` gains a section on the live catalog: the URL on a
   preview, staging and local; the production 404 rule; the check command; the baseline update
   command and when to use it; how to read a failure (the `playwright-report` diff). The ICR-18
   artifacts are called historical there and in the bundle README (OA 3).
6. **Gates green.** `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local` (which now
   also runs the catalog check, so Docker must be available).

## Design

### Route and shell (`apps/web/src/app/design-system/`)

The `[locale]` layout fetches Contentful navigation and footer and needs secrets, so the catalog does
not live under it. `app/layout.tsx` is a pass-through, so `design-system/layout.tsx` renders its own
`<html lang="en" suppressHydrationWarning>` and `<body className={`${fontVariables} font-sans
antialiased bg-background text-foreground`}>`, imports `../globals.css`, and wraps children in
`ThemeProvider` from `@idcr/ui/theme`. It imports nothing from `@lib/content`, `@src/components/shared`
or next-intl. Metadata: `title: "Design system"`, `robots: { index: false, follow: false }`. The guard
sits in the layout (not the page) so the 404 goes to `app/not-found.tsx`, which renders its own
`<html>`, without nesting two documents. Copy is English only: an internal tool, no locale keys.

`proxy.ts`: add `design-system` to the matcher's negative lookahead so next-intl does not redirect
`/design-system` to `/es-AR/design-system`:
`"/((?!_next|_vercel|api|trpc|monitoring|design-system).*)"`. Keep the comment style. A static route
`app/design-system` already wins over the dynamic `[locale]` segment.

### Registry and rendering (`apps/web/src/app/design-system/_catalog/`)

```ts
// registry.ts
export interface CatalogSection {
  readonly id: string; // kebab-case, unique, also the data-catalog-section value
  readonly title: string;
  readonly exports: readonly string[]; // runtime export names it demonstrates
  readonly overlay?: {
    // opened by the tests through [data-catalog-open="<id>"]
    readonly role:
      | "dialog"
      | "alertdialog"
      | "menu"
      | "listbox"
      | "tooltip"
      | "status"
      | "region";
  };
}
export const CATALOG_SECTIONS = [
  /* … */
] as const satisfies readonly CatalogSection[];
export type CatalogSectionId = (typeof CATALOG_SECTIONS)[number]["id"];
export const NON_VISUAL_EXPORTS = {
  cn: "class-name helper",
  Z_LAYERS: "z-index numbers, used by every overlay shown",
  MOTION_DURATIONS: "animation timings; screenshots disable animation",
  BRAND_COLOR_CSS_VARS: "CSS variable names behind the brand swatches",
  getPaginationRange: "page-number maths behind Pagination",
  ThemeProvider: "wraps the catalog itself",
} as const satisfies Record<string, string>;
```

Sections (ids; the implementer may split a section, never merge two components into one without
listing both exports): `foundations` (`LOGO`, `BRAND_COLORS`, `BRAND_FONTS`, `ELEVATIONS`: logo
variants, colour swatches, font samples, one card per elevation), `typography`, `button`
(+`buttonVariants`), `input`, `textarea`, `label`, `checkbox`, `select` (all `Select*`, overlay),
`field`, `dialog` (all `Dialog*`, overlay), `confirm-dialog` (overlay), `dropdown-menu` (all
`DropdownMenu*`, overlay with a checkbox item, radio group, label, separator, shortcut, sub-menu
trigger), `action-menu` (overlay), `card`, `table` (filled and empty body), `notice` (every
variant), `badge` (+`badgeVariants`), `avatar` (+`avatarVariants`, image from a local
`/assets/img` file and fallback, every size), `tabs`, `pagination` (first, middle, last page),
`segmented-toggle`, `sidebar` (all `Sidebar*` incl. `SidebarTooltip*` and `sidebarItemVariants`,
active and inactive items, collapsed variant), `divider`, `container`, `section-header`,
`page-header`, `empty-state`, `skeleton`, `tooltip` (+`TOOLTIP_CONTENT_CLASSES`, overlay), `spinner`,
`toast` (all `Toast*`, `Toaster`, `useToast`, `toast`; overlay: a button calls `toast()` with
`duration: Infinity` for each variant), `theme-toggle` (`ThemeToggle`, all three variants).

`Catalog.tsx` (`"use client"`) renders a header (title, `ThemeToggle`, a jump list of section links)
and then each registry entry through `SECTION_RENDERERS`, typed
`satisfies Record<CatalogSectionId, () => React.ReactNode>` so a registry id with no renderer fails
type-check. Section files under `_catalog/sections/*.tsx`, grouped by area (forms, overlays, data,
layout, feedback, navigation, foundations). Only tokens and shared components; the source-tree guards
in `apps/web/src/design-tokens.test.ts` (no raw palette classes, no arbitrary font sizes, fonts from
`@idcr/ui/fonts`) apply and must stay green; extend the guard's layout list if it enumerates layouts.
Overlays mount `Toaster` once in the catalog. No randomness, dates or remote images.

### Tests

| File                                                       | What it proves                                                                                                                                                                                                                                                                                                                    | How it fails on the old code                                                                                                                                   |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/app/design-system/catalog-enabled.test.ts`   | env matrix of `isDesignSystemCatalogEnabled`                                                                                                                                                                                                                                                                                      | module does not exist                                                                                                                                          |
| `apps/web/src/app/design-system/_catalog/registry.test.ts` | exports set equality (root and `/theme`), unique ids, no export listed twice, every section has an export, no `NON_VISUAL_EXPORTS` key is also in a section                                                                                                                                                                       | module does not exist; later, adding an export to `packages/ui/src/index.ts` without a section fails it                                                        |
| `apps/web/src/proxy.test.ts` (new cases)                   | the matcher regex skips `/design-system` and `/design-system/x`, still matches `/es-AR` and `/`                                                                                                                                                                                                                                   | the old matcher matches `/design-system`                                                                                                                       |
| `apps/web/scripts/design-system-check.test.mjs`            | image tag is `mcr.microsoft.com/playwright:v<root pin>-noble`; docker args include `--platform linux/amd64`, `--ipc=host`, the host-gateway mapping, the repo mounted at its own path, `--user uid:gid`, and pass `--update-snapshots` only in update mode; `@idcr/web`'s resolved `@playwright/test` version equals the root pin | script does not exist                                                                                                                                          |
| `apps/web/e2e/design-system/catalog.spec.ts`               | every registry section is visible; per-theme section screenshots, overlay screenshots, focus screenshot                                                                                                                                                                                                                           | route does not exist (404)                                                                                                                                     |
| `apps/web/e2e/design-system/a11y.spec.ts`                  | zero serious/critical axe violations, page and each overlay, both themes                                                                                                                                                                                                                                                          | route does not exist                                                                                                                                           |
| `apps/web/e2e/design-system/production-guard.spec.ts`      | `GET /design-system` on the `VERCEL_ENV=production` server answers 404                                                                                                                                                                                                                                                            | the route would not exist and answer 404 too: its teeth come from the unit matrix and from the catalog spec proving the same build serves 200 without the flag |

The e2e specs share `e2e/design-system/fixtures.ts`: a `themes` loop (`test.use({ colorScheme })`
per describe), `reducedMotion: "reduce"`, an `openOverlay(page, id, role)` helper (click
`[data-catalog-open=id]`, wait for the role to be visible), and the registry imported from the app
source (one list, no copy). Each test loads a fresh page.

### Playwright config (`apps/web/playwright.design-system.config.ts`)

`testDir: "./e2e/design-system"`, `snapshotPathTemplate: "{testDir}/__screenshots__/{projectName}/{arg}{ext}"`
(no platform suffix: baselines only ever come from the Linux image), `updateSnapshots: "none"` unless
the update flag is passed (missing baselines fail instead of being written), `expect.toHaveScreenshot`
defaults kept strict (no `maxDiffPixels` loosening), `use.baseURL` from `DESIGN_SYSTEM_BASE_URL`,
`retries: 0` (a flaky screenshot is a bug to fix, not to retry), `reporter: [["list"], ["html", {
open: "never" }]]`, no `webServer` (the wrapper starts the servers). The main `playwright.config.ts`
gains `testIgnore: ["design-system/**"]` so `pnpm e2e` against a preview never runs these.

### The one command (`apps/web/scripts/design-system-check.mjs`)

`pnpm design-system:check` (root, forwards to `@idcr/web`) and `pnpm design-system:update`
(same with `--update-snapshots`). Steps:

1. Fail with a clear message if `apps/web/.next/BUILD_ID` is missing ("build first:
   `pnpm --filter @idcr/web build`") or `docker` is not on `PATH` ("install Docker; see
   docs/architecture/design-system.md"). Never skip silently.
2. Start two `next start` servers from the existing build on `0.0.0.0`: port 3210 with `VERCEL_ENV`
   and `VERCEL_TARGET_ENV` removed from the env, port 3211 with `VERCEL_ENV=production`. Ports
   overridable by env. Wait until `/design-system` answers (200 and 404) or time out after 60 s.
3. `docker run --rm --platform linux/amd64 --ipc=host --add-host=host.docker.internal:host-gateway
--user <uid>:<gid> -e HOME=/tmp -e CI -e DESIGN_SYSTEM_BASE_URL=http://host.docker.internal:3210
-e DESIGN_SYSTEM_PROD_BASE_URL=http://host.docker.internal:3211 -v <repo>:<repo> -w <repo>/apps/web
mcr.microsoft.com/playwright:v<pin>-noble node node_modules/@playwright/test/cli.js test
--config playwright.design-system.config.ts [--update-snapshots]`. The browser and the test runner
   run in the image; the servers run on the host (same HTML and CSS either way). Mounting the repo at
   its own path keeps pnpm's symlinks valid.
4. Kill both servers on exit (also on SIGINT), exit with Docker's exit code.

`build:local` becomes `turbo run build && pnpm --filter @idcr/admin verify:trace && pnpm
design-system:check`, reusing the build it just made.

### CI (`.github/workflows/design-system.yml`)

Path-scoped like `trace-guard.yml` (a production build plus an image pull does not belong on doc-only
PRs): `apps/web/**`, `packages/**`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`,
`turbo.json`, the workflow itself. Steps: checkout, pnpm, Node 22, `pnpm install --frozen-lockfile`,
`pnpm --filter @idcr/web build` (blank env, no secrets), `pnpm design-system:check`, and on failure
`actions/upload-artifact@v4` with `apps/web/playwright-report` and `apps/web/test-results`.
`permissions: contents: read`. No secrets referenced.

## Assumptions

1. **The check runs inside `pnpm build:local`, not `pnpm test:local`.** It needs a production build,
   which `test:local` does not make and `build:local` does; the ticket allows "a named local check
   documented in local-checks.md", and putting it in a `commands.*` script is what makes merges rest
   on it (local-checks.md, first paragraph). Source: ticket Approach bullet 4, AC 4.
2. **Docker is a new local prerequisite.** Steelhaven's WSL has no Docker today (checked 2026-12-12:
   `docker` not on `PATH`; passwordless sudo available). The implementer installs Ubuntu's `docker.io`
   package (free, no Docker Desktop licence), enables the service, adds the user to the `docker` group,
   and records a dated step in `~/workspace/xantium-actions.md` for the Mac (Docker Desktop or Colima).
   Source: OA 2, user instructions on steelhaven changes sync does not carry.
3. **Host servers, browser in the image.** Only the browser and runner need to be in the image for
   identical pixels (OA 2); serving from the host avoids a second `pnpm install` inside Linux and works
   on both workstations. `--platform linux/amd64` keeps arm64 Macs on the same Chromium build.
4. **Per-section element screenshots, not one full-page shot.** A diff then names the component that
   changed, and files stay small (estimated about 160 PNGs, under 10 MB). Source: ticket "Done when".
5. **Hover is out; focus is one screenshot.** The ticket says "hover/focus where static"; hover has no
   static form, keyboard focus does.
6. **A new path-scoped workflow, not a job in `pr.yml`.** The `trace-guard.yml` precedent for heavy
   build jobs; the "design-system verification job" the ticket names does not exist in CI yet (the
   artifacts checker is not wired, and the CI guardrails ticket follows this one).
7. **Staging shows the catalog.** Staging reports `VERCEL_ENV=preview` (owner-brief lesson in
   `draft-headers.ts`), and OA 1 blocks only production.
8. **`@idcr/web`'s `@playwright/test` range is pinned exactly to `1.61.0`** (it resolves to that
   today), and a unit test pins it to the root, so the image tag and the runner can never drift.
9. **English-only catalog copy, no locale keys**: an internal reference page.

## Documents to update

- `docs/architecture/design-system.md`: new section "10. Live catalog and visual tests" (AC 5), §1
  states the ICR-18 HTML artifacts are historical, "See also" lists the catalog route and specs.
- `docs/architecture/local-checks.md`: new row `design-system.yml` → `pnpm build:local`; Fresh copy
  and Secrets sections mention Docker and that the check needs no secret.
- `apps/web/e2e/README.md`: drop the stale "zero specs" claim; describe the design-system suite, its
  own config, and that it never runs against a preview.
- `tasks/specs/design-system/README.md`: a note at the top that the bundle is historical, superseded by
  the live catalog at `/design-system`, kept for reference, not maintained (OA 3).
- `CLAUDE.md` (repo root): the i18n bullet's matcher-exclusion list gains `design-system`; the
  Commands and Testing rows add `pnpm design-system:check` / `design-system:update` and the Docker
  requirement, and drop the stale "no specs in Phase 1" wording; `design-system.md`'s docs-list entry
  mentions the live catalog.
- `.changeset/icr-251-design-system-catalog.md`: `@idcr/web` minor; `@idcr/ui` patch only if a
  primitive changed for an axe fix.
- Outside the repo: `~/workspace/xantium-actions.md` (Docker for the Mac, assumption 2).

## Production steps

### At release time

- After the production deploy, open `https://www.idcredentor.org/design-system` and confirm it answers
  404 (the site's not-found page). Do not run before the production deploy has finished.

### Not at release time

None.
