# ICR-258 plan: dynamic free ports for design-system:check

Spec: `tasks/specs/ICR-258-let-design-system-checks-from.md`.
Worktree: `.claude/worktrees/ICR-258`, branch `fix/ICR-258-let-design-system-checks-from`.
Evidence logs go to `/tmp/yoke-1000/ICR-258-*.log`.

## Checkpoint 1: dynamic port allocation, child-owned startup verification, and unit tests

- **Files:**
  - `apps/web/scripts/design-system-check.mjs`
  - `apps/web/scripts/design-system-check.test.mjs`
- **Steps (TDD):**
  1. Add `// @vitest-environment node` to `apps/web/scripts/design-system-check.test.mjs` and write
     the new unit tests first (`parseExplicitPort`, `isReservedPort`, `allocateFreePorts`,
     `formatPortsMessage`, `startVerifiedServer` covering explicit busy port with `0` decoy hits,
     auto-pick TOCTOU `EADDRINUSE` retry with `0` decoy hits, non-`EADDRINUSE` startup failure
     without retry, and child exit during HTTP probe). Run
     `pnpm --filter @idcr/web exec vitest run scripts/design-system-check.test.mjs` and confirm the
     new tests fail on the old code.
  2. Update `apps/web/scripts/design-system-check.mjs`:
     - Remove `DEFAULT_APP_PORT` and `DEFAULT_PROD_PORT`.
     - Implement and export `isReservedPort`, `parseExplicitPort`, `allocateFreePorts`,
       `formatPortsMessage`, and `startVerifiedServer`.
     - Update `main()` to parse optional `DESIGN_SYSTEM_APP_PORT` / `DESIGN_SYSTEM_PROD_PORT`
       overrides (rejecting invalid or duplicate overrides), allocate distinct free ports for any
       unset slot, start both servers via `startVerifiedServer` (tracking all live child processes in
       `runningServers` for cleanup on `exit`/`SIGINT`/`SIGTERM`/`finally`), print
       `formatPortsMessage(appPort, prodPort)` to stdout, and pass the verified ports into
       `buildDockerArgs()`.
     - Keep `playwrightImage`, `readRootPlaywrightVersion`, and `buildDockerArgs` backward
       compatible.
- **Verify:**
  - `pnpm --filter @idcr/web exec vitest run scripts/design-system-check.test.mjs` passes all
    existing and new tests.
  - `pnpm lint`, `pnpm type-check`, and `pnpm test:local` pass.
  - `git diff origin/main...HEAD -- apps/web/scripts/design-system-check.mjs` confirms no
    `DEFAULT_APP_PORT`, `DEFAULT_PROD_PORT`, `3210`, or `3211` remain in the script.
- **Commit:** `fix(ICR-258): allocate free ports per run in design-system check`

## Checkpoint 2: changeset

- **Files:**
  - `.changeset/icr-258-design-system-dynamic-ports.md` (`"@idcr/web": patch`, concise summary for
    ICR-258).
- **Verify:**
  - `pnpm changeset status` lists `@idcr/web` `patch`.
  - `pnpm format:check` passes.
- **Commit:** `chore(ICR-258): add changeset for dynamic design-system check ports`

## Checkpoint 3: documentation

- **Files:**
  - `docs/architecture/design-system.md` §10 ("The check"): document per-run OS port allocation,
    port output line, concurrent-worktree safety, and optional `DESIGN_SYSTEM_APP_PORT` /
    `DESIGN_SYSTEM_PROD_PORT` overrides.
- **Verify:**
  - `pnpm format:check` passes.
  - `pnpm lint` passes.
- **Commit:** `docs(ICR-258): document per-run port allocation for design-system check`

## Checkpoint 4: lesson (canon rule 15)

- Evaluate whether a non-obvious pitfall surfaced during implementation or verification that is not
  already encoded as code/test (for example, Docker host-gateway reachability on dynamic ephemeral
  ports or Next.js startup log behaviour). If nothing warrants a prose lesson, record
  "lesson: none, encoded as tests" in run notes and the PR body; otherwise record a concise entry in
  `tasks/lessons.md` per canon rule 15.

## Checkpoint 5: end-to-end proof (before the first gate)

Requires Docker and a built `@idcr/web` production bundle. Copy gitignored `apps/web/.env.local` and
`apps/admin/.env.local` from the main checkout into the worktree if needed for `turbo run build`
(never commit; verify `git status --porcelain` stays clean).

1. **AC 4 — single run (`pnpm build:local`):**
   - Run `pnpm build:local 2>&1 | tee /tmp/yoke-1000/ICR-258-single.log` in the ICR-258 worktree.
   - Verify exit code `0`, Playwright passes every test (`230 passed`, `0 failed`), and stdout
     includes `design-system-check: using app port <A>, prod port <B>` with distinct ports.
2. **AC 3 — old fixed ports `3210` and `3211` held by decoy servers:**
   - Start a Node script holding `0.0.0.0:3210` (returns `200`) and `0.0.0.0:3211` (returns `404`),
     recording request counts on both sockets, while running `pnpm design-system:check` in the
     ICR-258 worktree (`2>&1 | tee /tmp/yoke-1000/ICR-258-held-ports.log`).
   - Verify:
     - `pnpm design-system:check` exits `0` and passes every test.
     - Its stdout prints chosen ports `<A>` and `<B>` where neither is `3210` nor `3211`.
     - Both decoy servers on `3210` and `3211` report `0` requests received.
   - Stop the decoy servers cleanly.
3. **AC 1 & AC 2 — two worktrees running `pnpm design-system:check` simultaneously:**
   - Create a temporary detached worktree at `/tmp/yoke-1000/ICR-258-peer` at `HEAD`, install
     dependencies (`pnpm install --frozen-lockfile`), copy `.env.local` files if needed, and run
     `pnpm --filter @idcr/web build` in the peer worktree.
   - Launch `pnpm design-system:check` concurrently in both `.claude/worktrees/ICR-258` and
     `/tmp/yoke-1000/ICR-258-peer`, writing outputs to `/tmp/yoke-1000/ICR-258-concurrent-1.log`
     and `/tmp/yoke-1000/ICR-258-concurrent-2.log`, and `wait` for both PIDs.
   - Verify:
     - Both runs exit `0` and pass every Playwright test.
     - Both logs print `design-system-check: using app port <A>, prod port <B>`.
     - All four ports across the two runs are distinct (`A1`, `B1`, `A2`, `B2` are 4 unique ports).
   - Remove the temporary worktree cleanly via
     `git worktree remove --force /tmp/yoke-1000/ICR-258-peer` and confirm
     `git worktree list` no longer lists it and `git -C <mainRepoRoot> status --porcelain` is clean.
4. **No leaked servers:** Confirm no orphaned `next-server` / `next start` processes remain from
   either run.

- No commit (evidence only).

## Production steps

None at release time and none outside it (spec § Production steps).
