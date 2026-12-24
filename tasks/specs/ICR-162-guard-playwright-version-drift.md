# ICR-162: Guard against `@playwright/test` & `playwright-core` version drift across workspace

Ticket: https://linear.app/divinelab/issue/ICR-162 (Task, `chore`, component `shared`, QA: `standard` / suggested `light`)
Branch: `chore/ICR-162-guard-against-playwright-test-playwright`, from `origin/main`.

## Problem

Playwright is declared in three workspace manifests:

| Manifest                  | Package            | Current specifier | Consumer                                                                                                      |
| ------------------------- | ------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------- |
| `package.json` (root)     | `@playwright/test` | `1.61.0` (exact)  | `.claude/scripts/predica/*`, `design-system-check.mjs` Docker tag, `.github/workflows/pr.yml` cache key       |
| `apps/web/package.json`   | `@playwright/test` | `1.61.0` (exact)  | `apps/web` Playwright e2e and design-system catalog tests (`@axe-core/playwright` peers on `playwright-core`) |
| `apps/admin/package.json` | `playwright-core`  | `1.61.0` (exact)  | `/api/content/pdf-worker` serverless PDF renderer + `verify:trace`                                            |
| `apps/admin/package.json` | `@playwright/test` | `^1.61.0` (caret) | `apps/admin` Playwright e2e                                                                                   |

Today all entries happen to resolve to `1.61.0`, so pnpm shares one store entry and one Chromium
revision. However, `apps/admin/package.json` still uses caret `^1.61.0`, and nothing structurally
stops a future bump or transitive range from resolving a second `@playwright/test`, `playwright`, or
`playwright-core` version in `pnpm-lock.yaml`. A split version would cause:

- `pnpm exec playwright install chromium` (run from root) to provision a Chromium revision that does
  not match an app's Playwright version;
- `apps/web/scripts/design-system-check.mjs` (which derives the Docker image tag
  `mcr.microsoft.com/playwright:v<version>-noble` from root `package.json`) to mismatch an app's
  resolved `@playwright/test`;
- duplicate `playwright-core@*` store entries that risk breaking `apps/admin/next.config.ts`'s
  `outputFileTracingIncludes` glob (`playwright-core@*/.../browsers.json`) or splitting
  `@axe-core/playwright`'s `playwright-core` peer.

## 1. Reading of the acceptance criteria

1. **"`@playwright/test` (and `playwright-core` where declared) are kept in lockstep across root
   `package.json`, `apps/web/package.json`, and `apps/admin/package.json` (`apps/admin/package.json`
   currently uses caret `^1.61.0`)."**
   - Change `apps/admin/package.json` `devDependencies["@playwright/test"]` from `"^1.61.0"` to exact
     `"1.61.0"` so every manifest declaration across root `package.json`, `apps/web/package.json`,
     and `apps/admin/package.json` (`@playwright/test` and `playwright-core`) is exact-pinned to
     `1.61.0`.
   - Structurally enforce single-version resolution workspace-wide (including transitives) by adding
     three entries to root `package.json`'s existing `pnpm.overrides` block using pnpm 10's `$`
     direct-dependency reference syntax (verified against `https://pnpm.io/10.x/settings#overrides`
     and `pnpm@10.33.0`):
     ```json
     "@playwright/test": "$@playwright/test",
     "playwright": "$@playwright/test",
     "playwright-core": "$@playwright/test"
     ```
     This keeps root `devDependencies["@playwright/test"]` as the single source of truth (`1.61.0`),
     keeps all literal-`X.Y.Z` readers (`apps/web/scripts/design-system-check.mjs`,
     `apps/web/scripts/design-system-check.test.mjs`, `.github/workflows/pr.yml`) working unchanged,
     and makes it structurally impossible for any workspace package or transitive dependency to
     resolve a second version of `@playwright/test`, `playwright`, or `playwright-core`.
   - Add a fast Vitest guardrail test (`apps/web/src/utils/__tests__/playwright-version.test.ts`,
     executed by `pnpm test:local`) that verifies manifest exact-pin lockstep across root and all
     workspace packages (`apps/*`, `packages/*`), root `pnpm.overrides` presence and `$` binding,
     `pnpm-lock.yaml` single-version resolution, and installed `node_modules` agreement.
   - Add root/workspace manifests and `pnpm-lock.yaml` to `turbo.json` `tasks.test.inputs` so a
     manifest or lockfile edit in any workspace package (such as `apps/admin/package.json`) always
     invalidates Turborepo's test cache and re-runs the guardrail.

2. **"`pnpm install` produces one consistent Playwright version in `pnpm-lock.yaml`."**
   - Running `pnpm install` updates `pnpm-lock.yaml` so:
     - `overrides:` records `'@playwright/test': 1.61.0`, `playwright: 1.61.0`, and
       `playwright-core: 1.61.0`;
     - `importers:` records exact `specifier: 1.61.0` and `version: 1.61.0` for every Playwright
       entry across `.`, `apps/web`, and `apps/admin`;
     - `packages:` contains **exactly one** entry each for `@playwright/test@1.61.0`,
       `playwright@1.61.0`, and `playwright-core@1.61.0` (zero duplicate Playwright versions);
     - `pnpm install --frozen-lockfile` succeeds cleanly at root and from app subdirectories
       (matching `apps/web/vercel.json` and `apps/admin/vercel.json`).

3. **"`pnpm test:local` (including `pnpm predica:smoke`) and `pnpm build:local` (including
   `verify:trace` and `design-system:check`) pass locally."**
   - Full local verification stack passes in the worktree with zero errors:
     - `pnpm type-check`
     - `pnpm lint`
     - `pnpm test:local` (includes `turbo run test` with the new `playwright-version.test.ts` and
       existing `design-system-check.test.mjs` + `workflow-triggers.test.ts`,
       `pnpm verify:design-system`, `.github/scripts/assert-review-posted.test.sh`, and
       `pnpm predica:smoke`)
     - `pnpm build:local` (includes both Next.js builds, `scripts/verify-built-css.mjs`,
       `apps/admin` `verify:trace`, and `pnpm design-system:check` in the pinned Docker image)
     - `pnpm format:check`

4. **"The rationale is documented (a one-liner near the dependency, or in
   `docs/architecture/predica-featured-image.md`)."**
   - Update `docs/architecture/predica-featured-image.md` (`## Requirements`) to document _why_
     `@playwright/test`, `playwright`, and `playwright-core` must stay in lockstep across root,
     `apps/web`, and `apps/admin`, how root `pnpm.overrides` (`"$@playwright/test"`) + exact pins +
     `apps/web/src/utils/__tests__/playwright-version.test.ts` enforce it, and how to bump
     Playwright safely.
   - Update the matching one-sentence pin note in `docs/architecture/design-system.md` (§10) so it
     accurately reflects workspace-wide lockstep (not only `@idcr/web`).

## 2. Files to add or change, and tests

| File                                                      | Action                    | Change                                                                                                                                                                                    | How the test fails on the old code                                                                                                                                                   |
| --------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `package.json`                                            | Edit                      | Add `"@playwright/test": "$@playwright/test"`, `"playwright": "$@playwright/test"`, and `"playwright-core": "$@playwright/test"` to `pnpm.overrides`.                                     | `playwright-version.test.ts` fails: root `pnpm.overrides` lacks the three Playwright overrides.                                                                                      |
| `apps/admin/package.json`                                 | Edit                      | Change `devDependencies["@playwright/test"]` from `"^1.61.0"` to `"1.61.0"`.                                                                                                              | `playwright-version.test.ts` fails: `apps/admin/package.json` uses non-exact caret specifier `"^1.61.0"` instead of `"1.61.0"`.                                                      |
| `pnpm-lock.yaml`                                          | Edit (via `pnpm install`) | Regenerate lockfile with the three Playwright overrides (`1.61.0`) and `apps/admin`'s exact `1.61.0` specifier.                                                                           | `playwright-version.test.ts` fails: `pnpm-lock.yaml` `overrides:` lacks `@playwright/test`, `playwright`, `playwright-core`, and `apps/admin` importer uses specifier `^1.61.0`.     |
| `apps/web/src/utils/__tests__/playwright-version.test.ts` | Add                       | Self-contained Vitest (`// @vitest-environment node`) guardrail with pure manifest/lockfile validators, unit tests (including mutation cases), and live repo + `node_modules` assertions. | Run against `origin/main` (red proof): fails on `apps/admin/package.json` caret `^1.61.0`, missing root `pnpm.overrides` entries, and missing `pnpm-lock.yaml` `overrides:` entries. |
| `turbo.json`                                              | Edit                      | Expand `tasks.test.inputs` to include `$TURBO_ROOT$/package.json`, `$TURBO_ROOT$/pnpm-lock.yaml`, `$TURBO_ROOT$/apps/*/package.json`, and `$TURBO_ROOT$/packages/*/package.json`.         | Without these inputs, drifting `apps/admin/package.json` alone can hit Turborepo's cached `@idcr/web#test` pass instead of re-running `playwright-version.test.ts`.                  |
| `docs/architecture/predica-featured-image.md`             | Edit                      | Document the Playwright lockstep rationale, `pnpm.overrides` + Vitest guardrail, and bump procedure under `## Requirements`.                                                              | n/a (documentation)                                                                                                                                                                  |
| `docs/architecture/design-system.md`                      | Edit                      | Update the §10 sentence describing the Playwright pin check so it reflects workspace-wide lockstep (root, `@idcr/web`, `@idcr/admin`, and `playwright-core`).                             | n/a (documentation)                                                                                                                                                                  |

### Test details

- **File:** `apps/web/src/utils/__tests__/playwright-version.test.ts`
  - Line 1: `// @vitest-environment node` (per the ICR-241 lesson in `docs/product/owner-brief.md`
    so `node:fs` and `import.meta.url` stay `file://` under `apps/web`'s jsdom Vitest config).
  - Reference `// See docs/architecture/predica-featured-image.md` per `yoke:scribe` rule 3.
  - Placed under `apps/web/src/utils/__tests__/` so it matches both `apps/web/vitest.config.ts`
    (`src/**/*.{test,spec}.{ts,tsx}`) and `yoke.config.json` → `risk.testPaths`
    (`apps/*/src/**/*.test.ts`), stays outside `risk.sensitivePaths`, and keeps all helper logic
    self-contained (same pattern as `workflow-triggers.test.ts` in ICR-262) so `redproof` executes
    cleanly on `origin/main` with zero missing-module errors.
  - **Pure helpers & unit tests** (zero external dependencies; parses `pnpm-lock.yaml` v9
    deterministically by top-level section):
    - `validatePlaywrightManifests(rootPkg, workspacePkgs)`: returns structured `{ ok: true, pin }`
      or `{ ok: false, errors: string[] }`. Verifies:
      - root `devDependencies["@playwright/test"]` exists and matches `/^\d+\.\d+\.\d+$/`;
      - root `pnpm.overrides` defines `"@playwright/test"`, `"playwright"`, and `"playwright-core"`,
        each set to `"$@playwright/test"`;
      - every manifest across root and all workspace packages (`apps/*`, `packages/*`) that declares
        `@playwright/test`, `playwright`, or `playwright-core` in `dependencies` or
        `devDependencies` uses the exact `pin` string (no `^`, `~`, `*`, or different version).
    - `validatePlaywrightLockfile(lockfileText, expectedPin)`: returns `{ ok: true }` or
      `{ ok: false, errors: string[] }`. Verifies:
      - `overrides:` section pins `@playwright/test`, `playwright`, and `playwright-core` to
        `expectedPin`;
      - `packages:` section contains **exactly one** resolved version each for `@playwright/test`,
        `playwright`, and `playwright-core`, all equal to `expectedPin`;
      - `importers:` section has every `@playwright/test`, `playwright`, and `playwright-core`
        `specifier` and `version` equal to `expectedPin`.
    - Unit tests cover valid fixtures plus rejection of: caret specifier (`^1.61.0`), mismatched
      pin (`1.62.0`), missing `pnpm.overrides` entry, hardcoded override instead of
      `"$@playwright/test"`, duplicate `playwright-core@1.62.0` entry in `packages:`, missing
      `overrides:` entry in lockfile, and drifting importer specifier in lockfile.
  - **Live repository invariant tests:**
    - Reads root `package.json` plus all `apps/*/package.json` and `packages/*/package.json`
      manifests (asserting `apps/web` and `apps/admin` are included) and asserts
      `validatePlaywrightManifests` returns `{ ok: true }`.
    - Reads `pnpm-lock.yaml` and asserts `validatePlaywrightLockfile` returns `{ ok: true }`.
    - Reads installed `package.json` versions from `node_modules/@playwright/test`,
      `apps/web/node_modules/@playwright/test`, `apps/admin/node_modules/@playwright/test`, and
      `apps/admin/node_modules/playwright-core`, asserting all equal `rootPin`.
  - **Red proof on old code (`origin/main`):** fails immediately on the live repository tests
    because (a) `apps/admin/package.json` declares `"@playwright/test": "^1.61.0"`, (b) root
    `package.json` `pnpm.overrides` does not lock `@playwright/test`, `playwright`, or
    `playwright-core`, and (c) `pnpm-lock.yaml` `overrides:` does not lock them and `apps/admin`
    importer has `specifier: ^1.61.0`.

## Assumptions

1. **Use root `pnpm.overrides` with pnpm 10 `$` references (`"$@playwright/test"`) rather than
   `pnpm-workspace.yaml` `catalog:`.** The ticket explicitly lists `pnpm.overrides` as the cheapest
   preferred option ("Options, cheapest first … Either way, keep the two in lockstep"). Three live
   readers (`apps/web/scripts/design-system-check.mjs:33`,
   `apps/web/scripts/design-system-check.test.mjs:187`, `.github/workflows/pr.yml:187`) read root
   `package.json`'s `devDependencies["@playwright/test"]` verbatim as `X.Y.Z`; `catalog:` would
   replace that string with `"catalog:"` and break all three while failing to constrain transitive
   dependencies. Using `"$@playwright/test"` in root `pnpm.overrides` — verified against official
   pnpm 10.x docs (`https://pnpm.io/10.x/settings#overrides`) and `pnpm@10.33.0` — enforces one
   version across the entire workspace and transitives while keeping root
   `devDependencies["@playwright/test"]` as the single version literal. Source: ticket
   `## Suggested approach`, `https://pnpm.io/10.x/settings#overrides`, `package.json`,
   `apps/web/scripts/design-system-check.mjs`, `.github/workflows/pr.yml`.
2. **Override all three Playwright packages (`@playwright/test`, `playwright`, `playwright-core`)
   to `"$@playwright/test"`.** In `pnpm-lock.yaml`, `@playwright/test@1.61.0` depends on
   `playwright@1.61.0`, which depends on `playwright-core@1.61.0`. Locking all three prevents an
   intermediate `playwright` or direct/transitive `playwright-core` version split. Source:
   `pnpm-lock.yaml`, AC 1–2.
3. **Keep Playwright at `1.61.0` (no version upgrade).** Bumping Playwright is out of scope and
   would require regenerating Docker-rendered design-system screenshot baselines. Source: AC 1–3,
   `apps/web/scripts/design-system-check.mjs`, `06-autonomous-runner.md` (never widen scope).
4. **Place the workspace-wide Vitest guard at
   `apps/web/src/utils/__tests__/playwright-version.test.ts` and keep
   `apps/web/scripts/design-system-check.test.mjs` unchanged.** `apps/*/src/**/*.test.ts` is in
   `yoke.config.json` → `risk.testPaths` (so `redproof` recognizes and runs it), matches
   `apps/web/vitest.config.ts`, follows the `ICR-262` `workflow-triggers.test.ts` pattern, and uses
   `// @vitest-environment node` per the `ICR-241` owner-brief lesson. Source: `yoke.config.json`,
   `apps/web/vitest.config.ts`, `docs/product/owner-brief.md`, `tasks/specs/ICR-262-*.md`.
5. **Extend `turbo.json` `tasks.test.inputs` with root/workspace manifests and `pnpm-lock.yaml`.**
   Without these inputs, an edit to `apps/admin/package.json` would not invalidate `@idcr/web#test`
   in Turborepo. Mirrors the `$TURBO_ROOT$/.github/workflows/**` pattern landed in `ICR-262`.
   Source: `turbo.json`, `docs/architecture/local-checks.md`.
6. **No `.changeset/*.md` file is added.** Ticket commit type is `chore` with no runtime code or
   version change in any workspace package. Source: `docs/architecture/versioning.md`.
7. **Do not modify `.github/workflows/*.yml` or `apps/admin/vitest.config.ts`.** All hosted
   workflows remain manual `workflow_dispatch`-only (`ICR-262` / `ICR-244` standing answer), and
   `apps/admin/vitest.config.ts` (scout stray observation about `verify-pdf-trace.test.mjs`) is out
   of scope for ICR-162. Source: `docs/product/owner-brief.md` (pending brief `ICR-244`),
   `06-autonomous-runner.md` (never widen scope).

## Documents to update

- `docs/architecture/predica-featured-image.md` — expand `## Requirements` to explain why
  `@playwright/test`, `playwright`, and `playwright-core` must stay in lockstep across root,
  `apps/web`, and `apps/admin`, how root `pnpm.overrides` (`"$@playwright/test"`) + exact pins +
  `apps/web/src/utils/__tests__/playwright-version.test.ts` enforce it, and how to bump Playwright
  safely.
- `docs/architecture/design-system.md` — update the §10 sentence describing the Playwright pin test
  so it reflects workspace-wide lockstep (`pnpm.overrides` + `playwright-version.test.ts` across
  root, `@idcr/web`, `@idcr/admin`, and `playwright-core`), not only `@idcr/web`.

## Production steps

### At release time

None.

### Not at release time

None.
