# Local checks and the hosted pull-request pipeline

> **Last reviewed:** 2026-12-25 (ICR-134).

Merges rest on checks run on the workstation (the commands in `yoke.config.json` → `commands`), not
on hosted GitHub Actions runs, whose allowance is small. Per Yoke Spec DL-627 (ICR-262), **all 6
hosted workflows** under `.github/workflows/` (`pr.yml`, `trace-guard.yml`, `design-system.yml`,
`claude-code-review.yml`, `claude.yml`, and `release.yml`) are **manual-only**
(`on: workflow_dispatch`) with zero automatic triggers. Every step in those hosted workflows is
listed here beside the local command that covers it, or the reason it needs none. When a hosted step
is added or changed, update this table and the matching local script in the same change.

| Hosted step (workflow → job)                                                      | Local command (`commands.*`)             | Notes                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pr.yml` → `eslint-tsc`: `pnpm run lint`                                          | `pnpm lint` (`commands.lint`)            | Same command: runs `turbo run lint` across workspace packages, `pnpm run lint:claude-scripts` (`.claude/scripts/eslint.config.mjs` over `.claude/scripts/**/*.mjs`), and `pnpm run format:check` (`prettier --check .`).          |
| `pr.yml` → `eslint-tsc`: `pnpm run type-check`                                    | `pnpm type-check` (`commands.typecheck`) | Same command.                                                                                                                                                                                                                     |
| `pr.yml` → `eslint-tsc`: `pnpm test`                                              | `pnpm test:local` (`commands.test`)      | `turbo run test`, the first part of `test:local`.                                                                                                                                                                                 |
| _(local-only, ICR-244)_ Design-system guardrails (`pnpm verify:design-system`)    | `pnpm test:local` (`commands.test`)      | Runs `tasks/specs/design-system/verify-artifacts.mjs` (static + `tokens.css` parity + rendered Chromium hit targets) and the code-level Vitest guardrails in `@idcr/ui`, `@idcr/web`, and `@idcr/admin` (`design-system.md` §11). |
| `pr.yml` → `review-guard`: `.github/scripts/assert-review-posted.test.sh`         | `pnpm test:local` (`commands.test`)      | Runs against a stubbed `gh`; needs only bash, jq and awk.                                                                                                                                                                         |
| `pr.yml` → `predica-scripts`: Playwright Chromium + `pnpm predica:smoke`          | `pnpm test:local` (`commands.test`)      | Headless; needs Playwright's Chromium installed once (`pnpm exec playwright install chromium`). Offline: no API key or token.                                                                                                     |
| _(local-only, ICR-244)_ Built CSS scan (`node scripts/verify-built-css.mjs`)      | `pnpm build:local` (`commands.build`)    | Runs right after `turbo run build`; asserts `.z-modal` + `.shadow-card` present and zero `.z-50` / `.shadow-black\/20` / numeric `.z-\d+` in `apps/{web,admin}/.next/static/**/*.css`.                                            |
| `trace-guard.yml`: `pnpm --filter @idcr/admin build` + `verify:trace`             | `pnpm build:local` (`commands.build`)    | `turbo run build` builds both apps, then `verify-built-css.mjs`, then the admin PDF worker trace check.                                                                                                                           |
| `design-system.yml`: `pnpm --filter @idcr/web build` + `pnpm design-system:check` | `pnpm build:local` (`commands.build`)    | Catalog screenshots and axe in the pinned Playwright Docker image. Needs Docker. Update baselines with `pnpm design-system:update`.                                                                                               |
| `pr.yml` → `validate-pr-title` (`commitlint` via optional `pr_number` input)      | none                                     | Not a code check. The integrator builds the conventional title in code; runs only when `pr_number` is supplied on manual dispatch.                                                                                                |
| `claude-code-review.yml`, `claude.yml`                                            | none                                     | Hosted AI review and mention bot, advisory (manual `workflow_dispatch`). Under full autonomy yoke's own reviewers run locally.                                                                                                    |
| `release.yml`: `changeset version` + `changeset tag` + atomic push                | none                                     | Triggered manually via `workflow_dispatch` when cutting package versions (`docs/architecture/versioning.md`).                                                                                                                     |

## Manual-trigger and Prettier/lint-staged guards

`apps/web/src/utils/__tests__/workflow-triggers.test.ts` (run by `pnpm test:local`) scans every
`.github/workflows/*.{yml,yaml}` file using the same `on:` parsing and automatic-trigger rules as
`plugins/yoke/lib/workflow-triggers.mjs` (allowing only `workflow_dispatch`, `workflow_call`,
`release`, or tag-only `push`) and fails on any automatic trigger or unreadable `on:` syntax.
`apps/web/src/utils/__tests__/prettier-lint-staged.test.ts` guards `.prettierignore` (including the
static design-system HTML exclusions), the `pnpm run format:check` gate inside `pnpm lint`, and
monorepo-wide `lint-staged` Prettier/ESLint routing. `turbo.json` includes both
`$TURBO_ROOT$/.github/workflows/**` and `$TURBO_ROOT$/.prettierignore` in `tasks.test.inputs` so
workflow and ignore edits always invalidate the Turborepo test cache.

## Secrets

None of the local checks needs a secret: lint, type-check, unit tests, the fixture test, the predica
smoke (`--no-ai`, offline payload) and both production builds run with blank env files. A build that
starts to need a secret is a gap to record here. The design-system check (the end of
`build:local`) needs none either: it serves the build it just made, with no sign-in.

## Fresh copy

On a fresh worktree: `pnpm install --frozen-lockfile`, then `pnpm lint`, `pnpm type-check`,
`pnpm test:local` and `pnpm build:local`. The browser for the predica smoke is shared from
`~/.cache/ms-playwright` once installed. `@idcr/admin`'s real-Mongo replica-set integration suites
(`docs/architecture/admin-integration-testing.md`) download and cache the `mongod` binary once
under `~/.cache/mongodb-binaries` on first run and run offline thereafter with zero Atlas
credentials. `pnpm build:local` also needs **Docker** (the catalog check
runs Playwright in the `mcr.microsoft.com/playwright` image, pulled on first use; on Ubuntu/WSL
`sudo apt-get install -y docker.io`, then add the user to the `docker` group; on a Mac, Docker
Desktop or Colima). Without Docker the check stops with a message; it never skips silently.
