# ICR-262: Convert GitHub workflows to manual `workflow_dispatch` and clear tracked `yoke doctor` warnings

Ticket: https://linear.app/divinelab/issue/ICR-262 (Chore, `chore`, component `infra`, QA: `light`)
Branch: `chore/ICR-262-convert-github-workflows-to-manual`, from `origin/main`.

## Problem

All 6 hosted GitHub Actions workflows under `.github/workflows/` still carry automatic triggers
(`pull_request`, `push`, `issue_comment`, `pull_request_review_comment`, `issues`,
`pull_request_review`). Under Yoke Spec DL-627 (`plugins/yoke/docs/local-checks.md`), local checks
run by yoke (`yoke.config.json` → `commands`) are the merge record and hosted workflows start by
hand only (`on: workflow_dispatch`). In addition, `yoke.config.json` currently produces 3
repo-tracked warnings in `doctor.mjs` (`config-v7`, `config-v18`, `full-isolation`) alongside the
`local-checks` warning, and `risk.sensitivePaths` needs an audit against the live repository tree.

## 1. Reading of the acceptance criteria

1. **"All 6 workflow files under `.github/workflows/` (`pr.yml`, `trace-guard.yml`,
   `design-system.yml`, `claude-code-review.yml`, `claude.yml`, and `release.yml`) trigger only on
   `on: workflow_dispatch` with zero automatic triggers."**
   - Every one of the 6 workflow files replaces its existing `on:` trigger block with the exact
     manual trigger `on: workflow_dispatch`.
   - Job definitions, permissions, concurrency, and steps stay intact so any workflow can still be
     invoked manually from GitHub Actions when needed; only automatic `on:` triggers (and comments
     that specifically describe the removed automatic path/branch triggers) are updated.
   - Verified by `workflow-triggers.mjs` / the new Vitest test reporting `[]` (zero automatic
     triggers) for all 6 files, and by `doctor.mjs` reporting `ok` for `local-checks`.

2. **"A fast Vitest test executed by `pnpm test:local` scans every `.github/workflows/*.{yml,yaml}`
   file using the same `on:` parsing and automatic-trigger rules as
   `plugins/yoke/lib/workflow-triggers.mjs` (allowing only `workflow_dispatch`, `workflow_call`,
   `release`, or tag-only `push`) and fails on any automatic trigger or unreadable `on:` syntax,
   with unit tests covering both allowed and rejected cases."**
   - Add `apps/web/src/utils/__tests__/workflow-triggers.test.ts` with `// @vitest-environment node`
     at line 1 (so `node:fs` and `import.meta.url` stay `file://` under `apps/web`'s jsdom Vitest
     config, matching the ICR-241 lesson in `docs/product/owner-brief.md`).
   - Implement `readWorkflowTriggers`, `startsOnItsOwn`, and `automaticTriggers` directly inside the
     test file matching `plugins/yoke/lib/workflow-triggers.mjs` rule-for-rule:
     - Top-level `on:`, `"on":`, or `'on':` key; scalar, flow list, block list, and block map with
       child `filters` (including `- cron:` list items); comments (respecting quoted `#`) and blank
       lines ignored.
     - Unreadable forms return `{ ok: false, reason }` / `null` (never `[]`): non-string input,
       missing top-level `on:`, flow map (`{ ... }`), anchor (`&`), alias (`*`), block scalar
       (`|`, `>`), tag (`!`), unclosed flow list, empty `on:`, block list item containing `:` or
       disallowed prefix, event value starting with `[&*|>{!]`, or invalid indentation.
     - Allowed non-automatic triggers: `workflow_dispatch`, `workflow_call`, `release`, or `push`
       filtered by `tags` / `tags-ignore` with neither `branches` nor `branches-ignore` (other
       filters such as `paths` / `paths-ignore` do not make tag-only `push` automatic, per DL-627).
     - All other events (e.g., `pull_request`, `pull_request_target`, `push` without tags or with
       `branches`/`branches-ignore`, `schedule`, `issue_comment`, `issues`, `pull_request_review`,
       `pull_request_review_comment`, `repository_dispatch`) are automatic and returned sorted and
       deduplicated.
   - Repo scan test reads every `.yml` and `.yaml` file in `.github/workflows/` (resolved from
     `import.meta.url`), asserts the directory contains all 6 expected workflow files (and fails on
     any unreadable file or any non-empty `automaticTriggers` list), plus a mutation check proving
     that injecting `pull_request:` into a copy of `pr.yml` is caught.
   - Unit tests cover all allowed forms, rejected automatic events, tag-only vs branch `push`
     combinations, comment/blank-line handling, sorting/deduplication, and every unreadable syntax
     case.
   - Add `"inputs": ["$TURBO_DEFAULT$", "$TURBO_ROOT$/.github/workflows/**"]` to the `"test"` task
     in `turbo.json` so workflow-only edits always invalidate Turborepo's test cache during
     `pnpm test:local`.

3. **"`docs/architecture/local-checks.md` includes the `design-system.yml` to `pnpm build:local`
   (`pnpm design-system:check`) mapping row, documents `release.yml` and all hosted workflows as
   manual-only (`workflow_dispatch`), and updates its `Last reviewed` header."**
   - Keep the existing `design-system.yml` → `pnpm build:local` (`pnpm design-system:check`) row.
   - Add a `release.yml` row (`release.yml`: `changeset version` + `changeset tag` + atomic push →
     `none`, triggered manually via `workflow_dispatch` when cutting package versions).
   - Document explicitly that all 6 hosted workflows under `.github/workflows/` are manual-only
     (`on: workflow_dispatch`) with zero automatic triggers per Yoke Spec DL-627, and reference the
     Vitest trigger-guard test (`apps/web/src/utils/__tests__/workflow-triggers.test.ts`, executed
     by `pnpm test:local`).
   - Update the header to `> **Last reviewed:** 2026-12-23 (ICR-262).`
   - Update stale automatic-trigger references in sibling architecture docs (`versioning.md`,
     `contributing.md`, `design-system.md`) in the same PR so documentation does not drift.

4. **"`yoke.config.json` resolves all 3 repo-tracked config warnings from `doctor.mjs` and audits
   `risk.sensitivePaths`:"**
   - **`config-v7`**: Omit the redundant `"moveTo": "inTesting"` key from `merge` (and update
     `merge._note` to note that `mergedStatusOf()` in yoke defaults to `inTesting` from the area's
     Linear status defaults when `merge.moveTo` is omitted). Verified in
     `plugins/yoke/lib/status-follow.mjs` (`mergedStatusOf`) and `plugins/yoke/bin/merge.mjs`:
     post-merge transition behavior to `inTesting` is unchanged, `tracker` stays single-sourced in
     `yoke.area.json`, and rule V7 clears cleanly.
   - **`config-v18`**: Add top-level `"owner": { "trackerUsers": ["a90aaec6-fc88-4f06-bcff-48b10447358c"] }`
     matching `yoke.area.json` (with an optional `_note`), satisfying `config.schema.json` and
     clearing rule V18.
   - **`full-isolation`**: Replace `"stagingIsolatedFromProduction": true` under `declarations`
     with the structured isolation record matching `config.schema.json` and V19, grounded in
     `docs/architecture/admin-qa-account.md`, `docs/architecture/likes-and-mongodb.md`, and
     `docs/architecture/admin-database.md`:
     ```json
     "stagingIsolatedFromProduction": {
       "databases": {
         "staging": ["website-staging", "ministry-admin-staging"],
         "production": ["website", "ministry-admin"]
       },
       "sharedCluster": true,
       "accessLimitedBy": "Per-tier single-database MongoDB Atlas users (staging credentials have grants only on website-staging and ministry-admin-staging, never website or ministry-admin) plus fail-closed in-code URI database-name assertions",
       "signInProjects": {
         "staging": "idcr-admin-staging",
         "production": "idcr-admin"
       },
       "serviceAccountOwner": "idcr-admin-staging",
       "checkedAt": "2026-12-23"
     }
     ```
     Update `declarations._note` so it accurately describes the structured record.
   - **`risk.sensitivePaths` audit**: Every one of the 36 existing globs was audited against
     `git ls-files` on the live tree:
     - 35 of 36 entries match live tracked files (`apps/web/src/service/**`: 37,
       `apps/web/src/templates/**`: 7, `apps/web/src/app/api/**`: 13, `apps/web/src/proxy.ts`: 1,
       `apps/web/src/i18n/**`: 10, `apps/web/lib/content/**`: 36, `apps/web/config/headers.js`: 1,
       `apps/web/config/**`: 4, `apps/web/next.config.*`: 1, `apps/web/package.json`: 1,
       `package.json`: 1, `pnpm-lock.yaml`: 1, `turbo.json`: 1, `pnpm-workspace.yaml`: 1,
       `.github/**`: 9, `apps/admin/src/app/**`: 127, `apps/admin/src/proxy.ts`: 1,
       `apps/admin/src/service/**`: 64, `apps/admin/src/lib/auth/**`: 8,
       `apps/admin/src/lib/firebase/**`: 5, `apps/admin/**/permissions*`: 2,
       `apps/admin/package.json`: 1, `apps/admin/next.config.*`: 1,
       `apps/admin/src/lib/rbac/**`: 18, `apps/admin/src/lib/qa-auth/**`: 6,
       `apps/admin/src/lib/qa-db/**`: 6, `apps/admin/src/app/api/**`: 15,
       `apps/admin/scripts/**`: 7, `apps/web/vercel.json`: 1, `apps/admin/vercel.json`: 1,
       `packages/content/**`: 40, `scripts/**`: 1, `.claude/agents/**`: 5,
       `.claude/commands/**`: 1, `.claude/scripts/predica/predica-ingest-client.mjs`: 1,
       `yoke.config.json`: 1).
     - The sole 0-match entry is `.env*`, an intentional security guard explicitly preserved by AC 4.
     - Zero stale non-matching paths exist; all 36 entries are preserved intact (keeping explicit
       subset globs such as `apps/web/config/headers.js` and `apps/admin/src/app/api/**` avoids any
       risk-tier weakening). Record the 2026-12-23 audit result in `risk._note`.

5. **"`yoke.config.json` validates cleanly with `ajv-cli` against `config.schema.json`,
   `doctor.mjs` reports `ok` for `local-checks`, `config-v7`, `config-v18`, and `full-isolation`,
   and the full local check stack (`pnpm type-check && pnpm lint && pnpm test:local && pnpm
build:local`) passes."**
   - `npx --yes ajv-cli@5.0.0 validate --spec=draft2020 -s "<yokeRoot>/skills/canon/config.schema.json" -d yoke.config.json`
     exits 0.
   - `node "<yokeRoot>/bin/validate-config.mjs" --strict yoke.config.json` exits 0 with 0 errors and
     0 warnings (confirming V7, V18, and V19 all pass on the worktree config).
   - `node "<yokeRoot>/bin/doctor.mjs" --offline --cwd "<worktreePath>" --json`:
     - Pre-merge in the worktree, reports `level: "ok"` for `local-checks`, `config-v7`, and
       `config-v18`.
     - Because `doctor.mjs` evaluates `full-isolation` against `origin/HEAD` (base branch config),
       pre-merge validation proves the structured record via `ajv-cli`, `validate-config.mjs --strict`,
       and `parseIsolationDeclaration` against the worktree's `yoke.config.json`, while post-merge
       verification confirms `doctor.mjs` reports `level: "ok"` for all four (`local-checks`,
       `config-v7`, `config-v18`, and `full-isolation`) on `origin/main`.
   - Full local check stack passes: `pnpm type-check && pnpm lint && pnpm test:local && pnpm build:local`
     (plus `pnpm format:check` on edited files).

## 2. Files to add or change, and tests

| File                                                     | Action | Change                                                                                                                                                                          | How the test fails on the old code                                                                                                                 |
| -------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/pr.yml`                               | Edit   | Replace `on: [pull_request]` with `on: workflow_dispatch`.                                                                                                                      | `workflow-triggers.test.ts` fails: `pr.yml` reports `["pull_request"]` instead of `[]`.                                                            |
| `.github/workflows/trace-guard.yml`                      | Edit   | Replace `on: pull_request: paths: ...` with `on: workflow_dispatch`; update trigger comment.                                                                                    | `workflow-triggers.test.ts` fails: `trace-guard.yml` reports `["pull_request"]` instead of `[]`.                                                   |
| `.github/workflows/design-system.yml`                    | Edit   | Replace `on: pull_request: paths: ...` with `on: workflow_dispatch`; update trigger comment.                                                                                    | `workflow-triggers.test.ts` fails: `design-system.yml` reports `["pull_request"]` instead of `[]`.                                                 |
| `.github/workflows/claude-code-review.yml`               | Edit   | Replace `on: pull_request: types: ...` with `on: workflow_dispatch`.                                                                                                            | `workflow-triggers.test.ts` fails: `claude-code-review.yml` reports `["pull_request"]` instead of `[]`.                                            |
| `.github/workflows/claude.yml`                           | Edit   | Replace multi-event `on:` block with `on: workflow_dispatch`.                                                                                                                   | `workflow-triggers.test.ts` fails: `claude.yml` reports 4 automatic events (`issue_comment`, `issues`, etc.).                                      |
| `.github/workflows/release.yml`                          | Edit   | Replace `on: push: branches: [main]` with `on: workflow_dispatch`.                                                                                                              | `workflow-triggers.test.ts` fails: `release.yml` reports `["push"]` instead of `[]`.                                                               |
| `apps/web/src/utils/__tests__/workflow-triggers.test.ts` | Add    | Self-contained Vitest (`// @vitest-environment node`) parser + unit tests + `.github/workflows` scan.                                                                           | Run against `origin/main` workflows (red proof): fails asserting all 6 workflows have `automaticTriggers === []`.                                  |
| `turbo.json`                                             | Edit   | Add `"inputs": ["$TURBO_DEFAULT$", "$TURBO_ROOT$/.github/workflows/**"]` to `"test"` task.                                                                                      | Without this, editing only `.github/workflows/*.yml` hits Turbo's cached `test` result instead of re-running Vitest.                               |
| `yoke.config.json`                                       | Edit   | Omit `merge.moveTo`, add `owner.trackerUsers`, replace `declarations.stagingIsolatedFromProduction` with structured record, record `risk.sensitivePaths` audit in `risk._note`. | `validate-config.mjs --strict` emits `[V7]` and `[V18]` warnings on old config; `doctor.mjs` warns on `config-v7`, `config-v18`, `full-isolation`. |
| `docs/architecture/local-checks.md`                      | Edit   | Add `release.yml` row, document manual-only `workflow_dispatch` for all 6 workflows + guard test, update `Last reviewed` to `2026-12-23 (ICR-262)`.                             | n/a (documentation)                                                                                                                                |
| `docs/architecture/versioning.md`                        | Edit   | Update `pr.yml` and `release.yml` sections to reflect manual `workflow_dispatch` triggers.                                                                                      | n/a (documentation)                                                                                                                                |
| `docs/architecture/contributing.md`                      | Edit   | Update CI jobs and release sections to reflect manual `workflow_dispatch` and local checks.                                                                                     | n/a (documentation)                                                                                                                                |
| `docs/architecture/design-system.md`                     | Edit   | Update §10 and "See also" notes to describe `design-system.yml` as manual-only (`workflow_dispatch`).                                                                           | n/a (documentation)                                                                                                                                |

### Test details

- **File:** `apps/web/src/utils/__tests__/workflow-triggers.test.ts`
  - Placed under `apps/web/src/` so it matches `apps/web/vitest.config.ts` (`src/**/*.{test,spec}.{ts,tsx}`),
    matches `yoke.config.json` → `risk.testPaths` (`apps/*/src/**/*.test.ts`), stays outside
    `risk.sensitivePaths` (`apps/web/config/**`), and keeps the parser helpers self-contained inside
    the test file so yoke's `redproof` (which checks out test files onto `origin/main`) runs cleanly
    without missing-module errors and fails directly on the 6 pre-conversion workflow files.
  - **Red proof on old code:** running `workflow-triggers.test.ts` against `origin/main` fails on
    the `.github/workflows/` scan because all 6 workflows have automatic triggers (`pull_request`,
    `push`, `issue_comment`, `issues`, `pull_request_review`, `pull_request_review_comment`).
  - **Green on new code:** all unit tests (allowed forms, rejected forms, tag-only vs branch `push`,
    sorting/dedup, unreadable `on:` syntax) plus the live `.github/workflows/` scan and mutation
    guard pass in `< 100 ms`.

## Assumptions

1. **Test location and self-contained parser in `apps/web/src/utils/__tests__/workflow-triggers.test.ts`.**
   The ticket requires a fast Vitest test run by `pnpm test:local` without naming an exact path.
   Placing it under `apps/web/src/utils/__tests__/` with `// @vitest-environment node` matches
   `apps/web/vitest.config.ts`, `yoke.config.json` (`risk.testPaths`), the ICR-241 owner-brief
   lesson, and allows `redproof` to evaluate the test cleanly against `origin/main`. Source:
   `apps/web/vitest.config.ts`, `yoke.config.json`, `docs/product/owner-brief.md` (ICR-241 lesson).
2. **Omitting `merge.moveTo` to resolve `config-v7`.** The ticket explicitly permits omitting the
   redundant `merge.moveTo` default when `tracker` lives in `yoke.area.json`. Verified in
   `plugins/yoke/lib/status-follow.mjs:38-42` (`mergedStatusOf`) and `plugins/yoke/bin/merge.mjs`:
   when `merge.moveTo` is omitted, yoke still transitions merged issues to `inTesting` via
   `DEFAULT_LINEAR_STATUSES`, while clearing `[V7]` without duplicating `yoke.area.json`'s
   `tracker` block. Source: AC 4, `plugins/yoke/lib/status-follow.mjs`, `yoke.area.json`.
3. **Preserving all 36 `risk.sensitivePaths` entries.** Auditing all 36 globs against
   `git ls-files` showed 35 match live tracked files and the sole 0-match glob is `.env*`
   (explicitly preserved by AC 4). Keeping overlapping subset globs (`apps/web/config/headers.js`,
   `apps/admin/src/app/api/**`, `apps/admin/**/permissions*`) preserves risk classification without
   weakening any guard. Source: AC 4, `git ls-files` audit, `06-autonomous-runner.md` (never lower
   risk tier).
4. **Including `serviceAccountOwner: "idcr-admin-staging"` in `stagingIsolatedFromProduction`.**
   Verified in `docs/architecture/admin-qa-account.md` that staging's Firebase service account belongs
   to project `idcr-admin-staging`. It is optional in `config.schema.json`, non-secret, and directly
   improves isolation auditability. Source: `config.schema.json`,
   `docs/architecture/admin-qa-account.md`.
5. **No `.changeset/*.md` file is added.** Ticket type is `Chore` (`chore` commit type), which maps
   to no changeset under `docs/architecture/versioning.md` and `yoke:canon` rule 10, and no runtime
   code in any workspace package changes. Source: `docs/architecture/versioning.md`, `ICR-262`
   metadata.
6. **Pre-merge vs post-merge verification of `doctor.mjs` `full-isolation`.** `doctor.mjs` checks
   `full-isolation` against `origin/HEAD` (`origin/main`), whereas `local-checks`, `config-v7`, and
   `config-v18` check the worktree directly. Pre-merge proof validates the structured record with
   `ajv-cli`, `validate-config.mjs --strict`, and `parseIsolationDeclaration` on the worktree
   config; post-merge verification confirms `doctor.mjs` reports `ok` on all 4 checks on
   `origin/main`. Source: `plugins/yoke/lib/tracker/doctor.mjs:1309-1402`.
7. **Worktree `pnpm build:local` env files.** As on prior tickets (e.g. ICR-257), if `turbo run
build` in the worktree needs local `.env.local` files, they are copied from the main checkout
   (gitignored, never committed) or run with blank env per `docs/architecture/local-checks.md`.
   Source: `docs/architecture/local-checks.md`, `docs/architecture/contributing.md`.

## Documents to update

- `docs/architecture/local-checks.md` — keep `design-system.yml` → `pnpm build:local`
  (`pnpm design-system:check`) row; add `release.yml` row; document all 6 hosted workflows as
  manual-only (`workflow_dispatch`) and document the Vitest trigger guard; update `Last reviewed` to
  `2026-12-23 (ICR-262)`.
- `docs/architecture/versioning.md` — update `pr.yml` semantic-title note and `release.yml` release
  flow section so they reflect manual `workflow_dispatch` rather than automatic push-to-`main`
  execution.
- `docs/architecture/contributing.md` — update "CI jobs (`.github/workflows/pr.yml`)" and
  "Releases (Changesets)" sections so they reflect manual `workflow_dispatch` and link to
  `local-checks.md` as the merge record.
- `docs/architecture/design-system.md` — update §10 and "See also" references to
  `.github/workflows/design-system.yml` to state it is manual-only (`workflow_dispatch`) and
  `pnpm build:local` is the authoritative check.

## Production steps

### At release time

None.

### Not at release time

None.
