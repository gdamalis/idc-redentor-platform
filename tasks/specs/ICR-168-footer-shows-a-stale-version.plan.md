# ICR-168 plan: remove stale package version from website footer

Spec: `tasks/specs/ICR-168-footer-shows-a-stale-version.md`.
Worktree: `.claude/worktrees/ICR-168`, branch `fix/ICR-168-footer-shows-a-stale-version`.

## Checkpoint 1: remove `package.json` version from `Footer.tsx` and add unit test

- **Files:**
  - `apps/web/src/components/shared/footer/Footer.tsx`
  - `apps/web/src/components/shared/footer/Footer.test.tsx`
- **Steps:**
  1. In `apps/web/src/components/shared/footer/Footer.test.tsx`, import `packageJson` from
     `../../../../package.json` and add the test
     `"renders the copyright notice without a package version or trailing pipe separator"` inside
     `describe("Footer", ...)` asserting:
     - normalized copyright paragraph text equals `© ${year} footer.copyright`;
     - copyright text does not contain `"|"`, `packageJson.version`, or `/\bv?\d+\.\d+\.\d+\b/i`;
     - `screen.getByText("footer.poweredBy")` is in the document.
  2. Run the targeted test against the unmodified `Footer.tsx` and confirm it fails because
     `| v<version>` is rendered (TDD red step).
  3. In `apps/web/src/components/shared/footer/Footer.tsx`, remove
     `import packageJson from "../../../../package.json";` (line 9) and remove ` | v{packageJson.version}`
     from the copyright `<p>` (lines 140–143) so it renders only
     `&copy; {new Date().getFullYear()} {t("footer.copyright")}`.
- **Verify:**
  - `pnpm --filter @idcr/web exec vitest run src/components/shared/footer/Footer.test.tsx` passes
    with both tests green.
  - `git grep -n "package.json" apps/web/src/components/shared/footer/Footer.tsx` returns no matches.
  - `pnpm type-check` and `pnpm lint` pass.
- **Commit:** `fix(ICR-168): remove stale package version from website footer`

## Checkpoint 2: update `docs/architecture/versioning.md`

- **Files:**
  - `docs/architecture/versioning.md`
- **Steps:**
  1. Add a concise section (e.g. `## Why package versions are not shown in UI`) documenting that
     neither `apps/web` nor `apps/admin` renders `package.json` versions in user-facing UI because
     version bumps land in `[skip ci]` commits that Vercel skips and do not map one-to-one to
     batched production releases.
  2. Explicitly list the three traceability sources:
     - Changesets per-package tags (`@idcr/web@x.y.z`, etc.) and per-app `CHANGELOG.md`;
     - Vercel deployment metadata (Git integration on previews/staging; `scripts/deploy-prod.sh`
       uploading `git archive HEAD` with `--meta githubCommitSha=<sha>` for production);
     - Linear releases (`idc-redentor-platform/YYYY.M.N`, linking to
       [`deployments.md`](./deployments.md)).
- **Verify:**
  - Confirm all clauses of AC 4 are addressed and relative links are valid Markdown (no Obsidian
    syntax).
  - `pnpm exec prettier --check docs/architecture/versioning.md` passes.
- **Commit:** `docs(ICR-168): document footer version omission and build traceability`

## Checkpoint 3: add `@idcr/web` patch changeset

- **Files:**
  - `.changeset/icr-168-remove-stale-footer-version.md`
- **Steps:**
  1. Create `.changeset/icr-168-remove-stale-footer-version.md`:

     ```markdown
     ---
     "@idcr/web": patch
     ---

     ICR-168: remove stale package.json version suffix from the public website footer
     ```

- **Verify:**
  - `pnpm exec changeset status` parses cleanly and lists `"@idcr/web"` as `patch`.
  - `pnpm exec prettier --check .changeset/icr-168-remove-stale-footer-version.md` passes.
- **Commit:** `chore(ICR-168): add patch changeset for website footer fix`

## Checkpoint 4: lesson (canon rule 15) — before the first gate

- **Files:** `<mainRepoRoot>/tasks/lessons.md` (gitignored; never committed) or none.
- **Steps:**
  1. Evaluate whether anything non-obvious surfaced during implementation. Because the guard is
     already encoded in `Footer.test.tsx` and the policy in `docs/architecture/versioning.md`, if
     nothing new was learned, write no entry and record
     `"lesson: none, covered by Footer.test.tsx and docs/architecture/versioning.md"` in run notes
     and the PR body.
- **Commit:** None.

## Checkpoint 5: end-to-end and full local verification (before the first gate)

- **Files:** None (verification only).
- **Steps & Verify:**
  1. **AC 5 (read-only check):** Confirm
     `git diff origin/main...HEAD -- .github/workflows/release.yml` is empty and that
     `.github/workflows/release.yml` still specifies `on: workflow_dispatch` only and keeps
     `[skip ci]` in the release commit message.
  2. **Out-of-scope guard:** Confirm
     `git diff origin/main...HEAD -- apps/web/public/locales/ apps/admin/ scripts/ apps/web/package.json`
     is empty.
  3. **AC 6 (full local checks, including Playwright design-system E2E):** Run
     `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` from the worktree
     root and confirm all exit `0`. (If Docker/ports are shared with another run, serialize
     `pnpm build:local`.)
  4. **AC 2 (live rendered website E2E on `idc-redentor-web`):** Verified by browser acceptance QA
     on the deployed `apps/web` target (preview/staging) across both `/es-AR` and `/en-US`,
     confirming the `<footer>` copyright paragraph displays the localized copyright text with no
     `| v<version>` suffix, no version number, and no stray `|` separator.
- **Commit:** None.

## Production steps

None at release time and none outside it (spec § Production steps).
