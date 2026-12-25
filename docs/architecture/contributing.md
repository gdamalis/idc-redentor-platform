# Contributing

> **Monorepo note:** the site lives under **`apps/web/`**, the Ministry Admin Panel under **`apps/admin/`**, and shared packages under **`packages/`** (`@idcr/config`, `@idcr/ui`, `@idcr/content`). Unqualified app paths in this doc (`src/…`, `lib/…`, `public/…`, `config/…`, `next.config.ts`, `tsconfig.json`, …) live under `apps/web/`; only `.claude/`, `docs/`, and `tasks/` stay at the repo root. Run commands at the root (Turbo proxies them) or scope with `pnpm --filter @idcr/web <task>` / `pnpm --filter @idcr/admin <task>`.

> **Purpose:** The day-to-day contributor flow — prerequisites, branch naming (`<type>/ICR-N-<slug>`), conventional commits, the PR-title rule and CI gates, Changesets release behavior, and the git-worktree workflow the agent harness uses.
> **Last reviewed:** 2026-12-25 (ICR-134)

## Prerequisites

- **Node 22.14.0** (`.nvmrc` — run `nvm use`).
- **pnpm** as the package manager. Do not use `npm` or `yarn`.
- A `.env.local` (or `.env`) with the **required** variables — copy `apps/web/.env.example` to `apps/web/.env.local` (and `apps/admin/.env.example` to `apps/admin/.env.local` if running the admin app) and fill in the values, using `CLAUDE.md`'s env tables as the reference for what each var means. Ask @gdamalis for the MongoDB / mail-provider / Firebase / Vercel Blob credentials.

```bash
nvm use
pnpm install            # at the repo root — runs husky via the prepare script (whole workspace)
cp apps/web/.env.example apps/web/.env    # then fill in the required vars (see CLAUDE.md)
pnpm dev                # at the repo root (Turbo proxies) — or scope with: pnpm --filter @idcr/web dev
```

> ⚠️ **`.env.example` is current.** It carries every runtime variable (it was brought up to date in
> ICR-114) — copy it as-is and fill in the values. **Never commit real secret values.**

> ⚠️ **Env files live in `apps/web/`, not the repo root.** Next.js loads `.env*` from the **app**
> directory (`apps/web/`), which is also Vercel's Root Directory. A `.env.local` placed at the
> **repo root is silently ignored** — nothing reads it. The symptom is a local `pnpm build` failing
> with `TypeError: Invalid URL` (input `'undefined'`) from
> `new URL(process.env.NEXT_PUBLIC_BASE_URL!)` in `apps/web/src/app/[locale]/layout.tsx`. This has
> repeatedly been misdiagnosed as a "pre-existing local build limitation" — it is not; the env file
> is just in the wrong directory. Put it at `apps/web/.env.local` (or `apps/web/.env`) and the
> production build succeeds.

## Quality gates (run before pushing)

```bash
pnpm type-check    # tsc --noEmit   (hyphenated — not `typecheck`)
pnpm lint          # turbo run lint (workspace packages) + lint:claude-scripts + format:check (prettier --check .)
pnpm test          # vitest run
pnpm build         # next build
pnpm format:check  # prettier --check . (also included in `pnpm lint`)
```

`lint-staged` (via husky `pre-commit`) auto-fixes and formats staged files across both the repo root and all four workspace packages (`apps/web`, `apps/admin`, `packages/ui`, `packages/content`): sequential `eslint --fix` followed by `prettier --write` on staged `*.{ts,tsx,js,jsx,mjs,cjs}` workspace files and `.claude/scripts/**/*.mjs` (using `.claude/scripts/eslint.config.mjs`), and `prettier --write` on root-scoped `ts,tsx,js,jsx,mjs,cjs` and all `json,md,css,yaml,yml` files. Commitlint (`commit-msg`) enforces the commit format. Local checks (`pnpm lint`, `pnpm type-check`, `pnpm test:local`, and `pnpm build:local`) are the authoritative merge record — see [`local-checks.md`](./local-checks.md). All hosted GitHub Actions workflows under `.github/workflows/` are manual-only (`on: workflow_dispatch`).

### Hosted workflows (`.github/workflows/pr.yml`, manual `workflow_dispatch`)

All 6 hosted workflows under `.github/workflows/` trigger only on `workflow_dispatch` (ICR-262 /
Yoke Spec DL-627) so hosted minutes are never spent automatically on every push or PR. When invoked
manually from GitHub Actions, `pr.yml` runs four jobs: `validate-pr-title`, `eslint-tsc` (lint +
type-check + Vitest), `review-guard`, and **`predica-scripts`**. Locally, `pnpm test:local` covers
Vitest (including `workflow-triggers.test.ts`), the review-guard fixtures, and `pnpm predica:smoke`
(see [`local-checks.md`](./local-checks.md)).

`predica-scripts` installs Chromium (`pnpm exec playwright install --with-deps chromium`, run from the
**repo root**) and then runs `pnpm predica:smoke`, which drives three scripts against the committed
fixture (`.claude/scripts/predica/__fixtures__/sample-sermon.json`):

| Script                                   | Asserts                                          |
| ---------------------------------------- | ------------------------------------------------ |
| `build-predica-pdf.mjs`                  | exit `0` + both locale PDFs written, each ≥ 1 KB |
| `build-predica-featured.mjs` (`--no-ai`) | exit `0` + `featured.png` written, ≥ 1 KB        |
| `build-sermon-entry.mjs`                 | exit `0` + prints `sermon.json: VALID`           |

The third case is the **schema gate** (ICR-116). The fixture has to satisfy two different validators —
`validateSermon` for the renderers and `validateSermonForEntry` for the sermon ingest payload builder — and for a
while it satisfied only the first, silently. Because the fixture is the one committed example of the
sermon contract, letting it drift means the next person to copy it inherits an invalid document. The
entry builder is invoked with no flags, which is a pure validate-and-summarise dry run: no network, no
credentials, no writes, so it is safe to run in CI.

The fixture also now exercises the PDF's **scripture-references render path**: adding the structured
top-level `scriptureReferences` array means `build-predica-pdf.mjs:240` (`renderScriptureReferences`) now
produces a real "Referencias bíblicas" / "Scripture references" section, which it previously skipped
entirely — the function returns `""` when the array is absent or empty. That is why the rendered PDFs
are meaningfully larger than before (138154/140783 → 163097/165716 bytes), and it means this CI gate now
covers a render path it never reached.

Note that `pnpm test` does **not** cover this file — `apps/web/vitest.config.ts` only globs
`src/**/*.{test,spec}.{ts,tsx}`, `lib/**/*.{test,spec}.{ts,tsx}`, `config/**/*.{test,spec}.{ts,tsx}`, and
`scripts/**/*.{test,spec}.mjs` under `apps/web`, so `.claude/**` is never in Vitest's scope. This job is
the only thing standing between the fixture and schema drift.

It exists because of ICR-145: `@playwright/test` is a **root** devDependency, since the `/predica`
scripts live at `.claude/scripts/predica/` and Node resolves bare specifiers by walking `node_modules`
upward from the _importing module's own directory_ — a walk that stops at the repo root and never
reaches `apps/web/node_modules`. Without the root dep, the scripts die with `ERR_MODULE_NOT_FOUND`.

Running `predica-scripts` on a clean runner via manual `workflow_dispatch` (in addition to
`pnpm test:local` locally) also verifies "works on a clean checkout" with no parent `node_modules`
and no symlink — a local worktree nests inside the main checkout, so Node's upward walk can escape
the worktree and find a stale workaround symlink, masking the bug.

The job is hermetic: the featured-image script runs with `--no-ai`, so it makes no network call and
needs no `GEMINI_API_KEY` or other secret.

## Branching

- **Never commit to `main`.** Always work on a feature branch (or, with the harness, in a worktree).
- **Branch name:** `<type>/ICR-N-<slug>` — e.g. `feat/ICR-42-add-events-jsonld`, `fix/ICR-17-contact-email-escape`.
- **`<type>`** is one of `feat` · `fix` · `refactor` · `perf` · `chore` · `docs` · `test` · `ci` (see `config.branchPrefixByType`). It drives the branch prefix, the commit type, and the release impact.
- **`ICR-N`** is the Linear issue key (`N` = the issue number). Working without a ticket? Use a descriptive slug and open the issue afterward so the work is tracked.

## Commits

- **Conventional Commits**, header ≤ 100 chars, body lines ≤ 100 chars. Example: `feat(ICR-42): add Event JSON-LD to come-meet-us`.
- Commit `<type>` should match the branch/ticket type. The issue's **type label** maps to it: Bug→`fix`, Story→`feat`, Task→`chore` (with an optional label override for `perf`/`refactor`).
- commitlint (`@commitlint/config-conventional`) rejects malformed messages at commit time.

## Pull requests

- **PR title MUST follow** `<type>(ICR-N): description` — e.g. `feat(ICR-42): add Event JSON-LD`. The yoke integrator builds the conventional title in code, and the manual `pr.yml` workflow validates it with `commitlint` when invoked with a `pr_number` input.
- Fill in the PR template; link the Linear issue.
- The harness `pr-author` opens the PR, flips it to ready, comments the PR link on the issue, and transitions the issue **In Progress → In Review**. If you're doing it by hand, do the same and transition the issue yourself.
- **A human reviews and merges.** No agent merges or transitions an issue to **Done** — Done means merged-and-closed by a person. See [`agent-harness.md`](./agent-harness.md).

## Releases (Changesets)

Releases use **[Changesets](https://github.com/changesets/changesets)** with **independent per-app
versioning** — `@idcr/web` and `@idcr/admin` each have their own version line; internal
`@idcr/config`/`@idcr/ui` version and cascade; the repo root is frozen. Full model:
[`versioning.md`](./versioning.md).

**The bump is decided by a `.changeset/*.md` file, not the commit type.** A PR with no changeset cuts
no release, whatever its title. Conventional Commit messages/PR titles still stand (built in code by
the yoke integrator and checked by `commitlint` when the manual `pr.yml` workflow is run with a `pr_number` input) — they drive history; only the _bump decision_ lives in changeset files. The
commit-type → bump mapping (standard preset):

| Commit type                          | Changeset bump                                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| `feat`                               | **minor**                                                                        |
| `fix`                                | **patch**                                                                        |
| `perf`                               | **patch**                                                                        |
| `docs`                               | **none** ← standardized: docs no longer cut a release (was a non-standard patch) |
| `chore` / `refactor` / `test` / `ci` | **none**                                                                         |

When triggered manually via `workflow_dispatch` on `main` (ICR-262 / Yoke Spec DL-627),
`.github/workflows/release.yml` versions + tags + pushes atomically if changesets are present (when
no changesets are present, it is a no-op). The release commit is
`chore(release): version packages [skip ci]`; per-app tags are `@idcr/web@<v>` etc. Nothing is
published to a registry (`private: true` everywhere). GitHub Releases are not created — per-app
`CHANGELOG.md` is the release-notes surface.

## The worktree workflow (harness default)

The agent harness isolates each ticket in a git worktree so parallel work and the user's checkout never collide:

```
.claude/worktrees/<ICR-N>      # one worktree per ticket, branched from origin/main
```

- `/yoke:work` creates the worktree (`config.worktree`: parent `.claude/worktrees`, name = `<ticket-id>`, base `origin/main`), then moves the issue Todo → In Progress.
- The yoke plugin's session-namer hook reads the worktree dir (or the branch) and titles the session `ICR-N-<slug>`. The naming is automatic — **don't run `/rename`**; the hook handles it and a manual rename is respected if you do set one.
- When you're working by hand and want isolation, create a worktree the same way (`git worktree add .claude/worktrees/ICR-N -b <type>/ICR-N-<slug> origin/main`) or use your tooling's worktree helper. Worktrees are gitignored.
- Clean up the worktree after the PR is merged.

## Scratchpads

- `tasks/todo.md` / `tasks/lessons.md` — personal/working notes (gitignored). Capture lessons here after a correction.
- `tasks/specs/` — implementation specs for non-trivial work; read the relevant spec before coding.

## Conventions recap

Follow the conventions in `CLAUDE.md` / `AGENTS.md`: TypeScript strict, `interface` over `type`, const maps over enums, `satisfies`, `??` over `||`, RSC-first, always `await` runtime APIs, named exports, lowercase-dash dirs, Zod at boundaries, `cn()` for classes, every UI string in both `public/locales/*.json`. When in doubt, read the surrounding code and match it.
