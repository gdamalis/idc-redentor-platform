# ICR-251 Plan: live design-system catalog page with screenshot and accessibility tests

Spec: `tasks/specs/ICR-251-live-design-system-catalog-page.md` (read it first; "reading n" = its
acceptance-criterion reading n, "A n" = its assumption n). One PR, branch
`feat/ICR-251-live-design-system-catalog-page`. Tests first in every checkpoint.

## Checkpoint 0: environment (no commit)

**Steps:** `pnpm install --frozen-lockfile` in the worktree. If `docker` is not on `PATH` (it is not on
steelhaven today, A 2): `sudo apt-get install -y docker.io`, `sudo systemctl enable --now docker`,
`sudo usermod -aG docker "$USER"`; until a new login picks up the group, run docker commands through
`sg docker -c '…'`. Then `docker pull --platform linux/amd64 mcr.microsoft.com/playwright:v1.61.0-noble`.
Add a dated item under **Open** in `~/workspace/xantium-actions.md`: install Docker Desktop (or Colima)
on the Mac so `pnpm build:local` and `pnpm design-system:update` run there, with the check command
`docker run --rm hello-world`.

**Verify:** `docker run --rm --platform linux/amd64 mcr.microsoft.com/playwright:v1.61.0-noble node -v`
prints a version.

## Checkpoint 1: production guard and route shell (AC 2)

**Files:** `apps/web/src/app/design-system/catalog-enabled.ts` + `.test.ts`,
`apps/web/src/app/design-system/layout.tsx`, `apps/web/src/app/design-system/page.tsx` (temporary
heading only), `apps/web/src/proxy.ts`, `apps/web/src/proxy.test.ts`.

**Steps:** write the env-matrix test (production by `VERCEL_ENV`, production by `VERCEL_TARGET_ENV`,
preview, staging, unset) and the matcher cases (`/design-system`, `/design-system/x` skipped; `/`,
`/es-AR`, `/es-AR/blog` matched; build the RegExp from `config.matcher[0]` anchored `^…$`); see them
fail. Implement `isDesignSystemCatalogEnabled(env = process.env)` in the injectable-env style of
`src/lib/draft-headers.ts`; the layout per spec "Route and shell" (`dynamic = "force-dynamic"`, guard
then `notFound()`, own `<html>`, fonts from `@idcr/ui/fonts`, `ThemeProvider`, `robots` noindex);
extend the matcher.

**Verify:** `pnpm --filter @idcr/web exec vitest run src/app/design-system src/proxy.test.ts
src/design-tokens.test.ts`; `pnpm --filter @idcr/web build`, then `next start -p 3210` and
`VERCEL_ENV=production next start -p 3211` from `apps/web`: `curl -s -o /dev/null -w '%{http_code}'`
gives 200 on 3210 and 404 on 3211 for `/design-system`; `/` on 3210 still redirects to `/es-AR`.

**Commit:** `feat(ICR-251): add the design-system route, hidden on production`

## Checkpoint 2: registry and completeness test (AC 1)

**Files:** `apps/web/src/app/design-system/_catalog/registry.ts` + `registry.test.ts`.

**Steps:** write the test (spec "Tests" table, row 2) importing `@idcr/ui` and `@idcr/ui/theme`; fill
`CATALOG_SECTIONS` and `NON_VISUAL_EXPORTS` per the spec's section list until it passes. Teeth: add a
dummy `export const __probe = 1` to `packages/ui/src/index.ts`, see the test fail naming `__probe`,
revert.

**Verify:** `pnpm --filter @idcr/web exec vitest run src/app/design-system/_catalog`.

**Commit:** `feat(ICR-251): add the catalog registry with an export-completeness test`

## Checkpoint 3: the catalog page (AC 1)

**Files:** `apps/web/src/app/design-system/_catalog/Catalog.tsx`, `_catalog/sections/*.tsx`,
`page.tsx`; a static asset reference for `Avatar` (existing `/assets/img/redentor_logo_100.png`).

**Steps:** build `SECTION_RENDERERS` typed `satisfies Record<CatalogSectionId, …>`; each section
`<section data-catalog-section={id} aria-labelledby>` with an `h2`; every overlay section has one
trigger carrying `data-catalog-open={id}`; `Toaster` mounted once; header with `ThemeToggle` and the
jump list. Only tokens and shared components (design-tokens guards stay green).

**Verify:** `pnpm --filter @idcr/web type-check`, `pnpm --filter @idcr/web lint`,
`pnpm --filter @idcr/web exec vitest run src/design-tokens.test.ts`; build + start, open
`http://localhost:3210/design-system` in a browser in light and dark at 1440 and 375 px and look at
every section and every overlay; no console errors or hydration warnings.

**Commit:** `feat(ICR-251): render every @idcr/ui export on the design-system catalog`

## Checkpoint 4: the Docker wrapper and Playwright config (AC 3, 4 plumbing)

**Files:** `apps/web/scripts/design-system-check.mjs` + `design-system-check.test.mjs`,
`apps/web/playwright.design-system.config.ts`, `apps/web/playwright.config.ts` (`testIgnore`),
`apps/web/package.json` (scripts `design-system:check`, `design-system:update`; `@playwright/test`
pinned `1.61.0`; devDependency `@axe-core/playwright` `4.14.1` exact), root `package.json` (scripts
forwarding to `@idcr/web`; `build:local` appends `&& pnpm design-system:check`), `pnpm-lock.yaml`.

**Steps:** unit test first (spec "Tests" row 4) against pure exported helpers
(`playwrightImage(version)`, `buildDockerArgs(options)`); then the script per spec "The one command",
with the helpers exported and the side effects behind `import.meta.main`-style guard
(`process.argv[1] === fileURLToPath(import.meta.url)`). `pnpm --filter @idcr/web add -D -E
@axe-core/playwright@4.14.1`.

**Verify:** `pnpm --filter @idcr/web exec vitest run scripts/design-system-check.test.mjs`;
`pnpm design-system:check` with no specs yet runs the container and exits 0 or "no tests found"
(acceptable at this checkpoint); missing build and missing docker each print their message and exit
non-zero (run `env PATH=/nonexistent "$(command -v node)" scripts/design-system-check.mjs` from
`apps/web`, and separately with `.next/BUILD_ID` temporarily renamed).

**Commit:** `feat(ICR-251): run design-system checks in the pinned Playwright image`

## Checkpoint 5: screenshot, axe and production-guard specs; baselines (AC 2, 3, 4)

**Files:** `apps/web/e2e/design-system/fixtures.ts`, `catalog.spec.ts`, `a11y.spec.ts`,
`production-guard.spec.ts`, `apps/web/e2e/design-system/__screenshots__/**` (generated), any
`packages/ui/src/components/**` fix an axe finding needs (with its unit test in the same file's test).

**Steps:** write the specs per spec "Tests" rows 5–7 and the fixture. Run `pnpm design-system:check`
first: every screenshot fails as missing (proves `updateSnapshots: "none"`). Fix every serious or
critical axe violation at its source (no disabled rules, no excludes; if a fix would reshape a
primitive's API, ask the product judge). Then `pnpm design-system:update`, inspect a sample of the
PNGs (each theme and width, every overlay), commit them. Run `pnpm design-system:check` twice in a row:
green both times (stability).

**Red proof (record in the PR body):** change one class in `packages/ui/src/components/badge/Badge.tsx`
(default variant background), rebuild `@idcr/web`, run the check: the `badge` section screenshots fail
in both themes and widths, nothing else; paste the failing test names. Revert, rebuild, green.
Also: stop the 3211 server's env flag (run it without `VERCEL_ENV`) once and see
`production-guard.spec.ts` fail, then restore.

**Verify:** `pnpm design-system:check` green; `ls apps/web/e2e/design-system/__screenshots__/*` shows
both projects; `du -sh` of the folder under 10 MB (A 4; if larger, report the size in the PR).

**Commit:** `test(ICR-251): add catalog screenshot, axe and production-guard tests with baselines`

## Checkpoint 6: CI workflow (AC 4)

**Files:** `.github/workflows/design-system.yml`.

**Steps:** per spec "CI". `permissions: contents: read`; no secrets; upload the report on failure.

**Verify:** `npx --yes action-validator .github/workflows/design-system.yml` if available, else a YAML
parse (`node -e "require('yaml')"` style or `python3 -c 'import yaml,sys;yaml.safe_load(open(sys.argv[1]))'`);
after the PR opens, the `design-system` job runs green on the PR (evidence: the run URL).

**Commit:** `ci(ICR-251): run the design-system screenshot and axe check on pull requests`

## Checkpoint 7: documents, changeset, lesson

**Files:** `docs/architecture/design-system.md` (new §10, §1 historical note, See also),
`docs/architecture/local-checks.md` (row, Fresh copy, Secrets, "Last reviewed"),
`apps/web/e2e/README.md`, `tasks/specs/design-system/README.md` (historical note at the top),
`CLAUDE.md` (matcher list, commands, testing), `.changeset/icr-251-design-system-catalog.md`
(`@idcr/web` minor; `@idcr/ui` patch only if checkpoint 5 changed a primitive). Lesson: write
`tasks/lessons/ICR-251.md` only if the run taught something not checkable in code; otherwise state
"nothing learned" in the PR body (canon rule 15).

**Verify:** `node tasks/specs/design-system/verify-artifacts.mjs` still prints `PASS` (the README edit
must not break the bundle checker); `pnpm format:check` on the touched docs; every command named in
the docs runs as written.

**Commit:** `docs(ICR-251): document the live catalog, baseline updates and local checks`

## Checkpoint 8: full gates (AC 6)

**Steps:** from the worktree root: `pnpm type-check`, `pnpm lint`, `pnpm test:local`,
`pnpm build:local` (now ends with the catalog check in Docker). All green; paste the tail of each in
the PR body.

**Commit:** none unless a gate needed a fix (`fix(ICR-251): …`).

## QA notes (for the acceptance step)

On the PR's web preview: `/design-system` shows every section in light and dark (toggle), desktop and
375 px; overlays open. Production 404 is proven by checkpoint 1's curl and `production-guard.spec.ts`
(QA never touches production); the release note carries the post-deploy 404 check.
