# ICR-190 plan: lint `.claude/scripts/**/*.mjs` in `pnpm lint` and `lint-staged`

Spec: `tasks/specs/ICR-190-lint-claude-scripts.md`.
Worktree: `.claude/worktrees/ICR-190`, branch: `chore/ICR-190-lint-coverage-lint-claude-scripts`.

## Checkpoint 1: add Node ESM ESLint config, root lint & `lint-staged` wiring, and lockfile update

- Files:
  - `.claude/scripts/eslint.config.mjs` (new)
  - `package.json`
  - `pnpm-lock.yaml` (updated via `pnpm install`)
- Steps:
  - Create `.claude/scripts/eslint.config.mjs` exporting a single-entry ESLint v9 flat config
    spreading `@eslint/js` `js.configs.recommended`, scoped to `files: ["**/*.mjs"]`, with
    `languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.nodeBuiltin } }`.
  - Add `"@eslint/js": "9.39.1"`, `"eslint": "9.39.1"`, and `"globals": "16.4.0"` to root
    `package.json` `devDependencies` (sorted alphabetically with existing entries).
  - Add `"lint:claude-scripts": "eslint --config .claude/scripts/eslint.config.mjs \".claude/scripts/**/*.mjs\""`
    to root `package.json` `scripts`, and update `"lint"` to
    `"turbo run lint && pnpm run lint:claude-scripts"`.
  - Add `".claude/scripts/**/*.mjs": "eslint --config .claude/scripts/eslint.config.mjs --fix"` to
    root `package.json` `lint-staged`.
  - Run `pnpm install` at the worktree root so `pnpm-lock.yaml` records the three root
    `devDependencies` against the existing `eslint@9.39.1`, `@eslint/js@9.39.1`, and
    `globals@16.4.0` entries without introducing duplicate package versions.
- Verify:
  - `git diff pnpm-lock.yaml` confirms only importer `.` entries were added and zero new duplicate
    `eslint`, `@eslint/js`, or `globals` versions were added under `packages:`.
  - `pnpm install --frozen-lockfile` exits `0`.
  - `pnpm run lint:claude-scripts` fails ONLY on `.claude/scripts/predica/build-predica-featured.mjs:447`
    (`no-undef` on `document`) and reports 0 errors on the other 6 scripts and
    `.claude/scripts/eslint.config.mjs`.
  - `pnpm exec prettier --check .claude/scripts/eslint.config.mjs package.json`.
- Commit: `chore(ICR-190): add Node ESM ESLint config and wire pnpm lint and lint-staged`

## Checkpoint 2: resolve pre-existing lint error in `build-predica-featured.mjs`

- Files:
  - `.claude/scripts/predica/build-predica-featured.mjs`
- Steps:
  - Add `// eslint-disable-next-line no-undef -- callback executes in Playwright's browser context where \`document\` is defined`
immediately above line 447 (`await page.evaluate(() => document.fonts.ready);`).
  - Leave all executable code untouched and leave `.claude/scripts/predica/predica-ingest-client.mjs`
    and the other 5 scripts unmodified.
- Verify:
  - `pnpm lint` exits `0` across all workspace packages and all `.claude/scripts/**/*.mjs` files.
  - `pnpm predica:smoke` exits `0` (PDFs + featured image + `sermon.json` payload builder).
  - `pnpm --filter @idcr/admin test -- src/service/predica/payload-builder.test.ts` passes.
  - `pnpm exec prettier --check .claude/scripts/predica/build-predica-featured.mjs`.
- Commit: `chore(ICR-190): document browser-context document global in build-predica-featured`

## Checkpoint 3: add Vitest guardrail test and Turbo test cache input

- Files:
  - `apps/web/src/utils/__tests__/claude-scripts-lint.test.ts` (new, `// @vitest-environment node`)
  - `turbo.json`
- Steps:
  - Create `apps/web/src/utils/__tests__/claude-scripts-lint.test.ts` covering: 1. Root `package.json` `scripts.lint`, `scripts["lint:claude-scripts"]`, root `devDependencies`
    (`eslint`, `@eslint/js`, `globals`), and presence of `.claude/scripts/eslint.config.mjs`. 2. Resolved ESLint config (`--print-config`) verifying `sourceType === "module"`, Node ESM
    globals present (`Object.hasOwn`), browser/CJS globals absent (`document`, `window`,
    `__dirname`, `require`), `no-undef` + `no-unused-vars` enabled as errors, and zero
    React/JSX/Next.js/TypeScript plugin rules. 3. Running root `eslint` on `.claude/scripts/**/*.mjs` exits `0`, covers every `.mjs` file under
    `.claude/scripts/`, and reports 0 errors and 0 warnings. 4. Deliberate violations via `--stdin --stdin-filename
.claude/scripts/predica/__synthetic_violation__.mjs` fail with non-zero exit code reporting
    that file path (`no-unused-vars`, `no-undef`, `document`, `__dirname`). 5. Root `package.json` `lint-staged` entry for `.claude/scripts/**/*.mjs` uses the same
    `--config .claude/scripts/eslint.config.mjs` config and matches `.claude/scripts/**/*.mjs`
    (via `lint-staged`'s `generateTasks`) while excluding root `scripts/` and workspace files.
  - Add `"$TURBO_ROOT$/.claude/scripts/**"` to `tasks.test.inputs` in `turbo.json`.
- Verify:
  - `pnpm --filter @idcr/web test -- src/utils/__tests__/claude-scripts-lint.test.ts` passes.
  - `pnpm type-check && pnpm lint` pass cleanly (no TS or ESLint errors in the new test).
- Commit: `test(ICR-190): add Vitest guardrail for .claude/scripts ESLint and lint-staged`

## Checkpoint 4: update documentation (`## Documents to update`)

- Files:
  - `docs/architecture/local-checks.md`
  - `docs/architecture/contributing.md`
  - `CLAUDE.md`
- Steps:
  - `docs/architecture/local-checks.md`: update the `pnpm lint` table row notes to describe both
    `turbo run lint` (workspace packages) and `pnpm run lint:claude-scripts`
    (`.claude/scripts/eslint.config.mjs` over `.claude/scripts/**/*.mjs`), and update
    `Last reviewed` to `2026-12-24 (ICR-190)`.
  - `docs/architecture/contributing.md`: update the `pnpm lint` and `lint-staged` lines under
    `## Quality gates` to note `.claude/scripts/**/*.mjs` linting with the Node ESM flat config, and
    update `Last reviewed` to `2026-12-24 (ICR-190)`.
  - `CLAUDE.md`: update the `pnpm lint` row in `## Commands` to reflect workspace packages plus
    `.claude/scripts/**/*.mjs`.
- Verify:
  - `pnpm exec prettier --check docs/architecture/local-checks.md docs/architecture/contributing.md CLAUDE.md`.
- Commit: `docs(ICR-190): document .claude/scripts ESLint coverage in local checks and contributing`

## Checkpoint 5: changeset and lesson (canon rule 15)

- Changeset: none (`chore` commit type; root `package.json` is frozen and no workspace runtime
  package changed; per `docs/architecture/versioning.md`).
- Lesson (canon rule 15): `tasks/lessons.md` is gitignored in this repository. Prevention for
  `.claude/scripts/` lint coverage regressions is encoded directly in
  `apps/web/src/utils/__tests__/claude-scripts-lint.test.ts` and `turbo.json` `tasks.test.inputs`.
  If implementation uncovers a non-obvious pitfall (for example an ESLint/lint-staged path-resolution
  edge case), append one concise lesson record to `<mainRepoRoot>/tasks/lessons.md` (never
  committed); otherwise record "lesson: none, encoded as a check" in the run notes.
- No commit required.

## Checkpoint 6: end-to-end verification (before the first gate)

- Run end-to-end proofs from `<worktreePath>` (leaving the working tree clean afterward):
  1. **AC 5 deliberate-violation proof (`pnpm lint`):** temporarily add an unused variable
     (`const __icr190TestUnused = 1;`) to `.claude/scripts/predica/__smoke__.mjs`, run `pnpm lint`,
     confirm it exits non-zero and reports `.claude/scripts/predica/__smoke__.mjs` (`no-unused-vars`),
     then restore `.claude/scripts/predica/__smoke__.mjs` with `git checkout --`.
  2. **AC 3 staged-file `lint-staged` proof:**
     - Temporarily add a benign trailing comment to `.claude/scripts/predica/__smoke__.mjs`, stage
       it (`git add`), run `pnpm exec lint-staged`, and confirm exit `0`.
     - Replace the comment with `const __icr190TestUnused = 1;`, stage it (`git add`), run
       `pnpm exec lint-staged`, and confirm non-zero exit reporting `no-unused-vars`.
     - Unstage and restore `.claude/scripts/predica/__smoke__.mjs` (`git reset HEAD --` and
       `git checkout --`) and verify `git status --short` is clean.
  3. **AC 6 full local check stack:** run `pnpm type-check`, `pnpm lint`, `pnpm test:local`,
     `pnpm build:local`, and `pnpm format:check`, confirming all pass with zero modifications to
     `.github/workflows/*.yml` (`git diff origin/main -- .github/workflows/` is empty).
- No commit (verification only).

## Production steps

None at release time and none outside it (spec `## Production steps`).
