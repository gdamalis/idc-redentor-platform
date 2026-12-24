# ICR-258: Let design-system checks from two worktrees run at the same time

Ticket: https://linear.app/divinelab/issue/ICR-258 (Bug, `fix`, risk standard)
Branch: `fix/ICR-258-let-design-system-checks-from`, from `origin/main` at `1d66c8e`.

## Problem

`apps/web/scripts/design-system-check.mjs` defaults to the fixed host ports `3210` (app server) and
`3211` (production-guard server). When two worktrees run `pnpm design-system:check` (or
`pnpm build:local`) at the same time, the second run either exits immediately because `3210`/`3211`
are in use, or—if a port is claimed in the gap between `isPortInUse()` and `next start`'s
`server.listen()`—`waitFor()` probes `http://localhost:<port>/design-system` without checking
whether its own child bound the port or exited, risking running Playwright against the other
worktree's server.

This change replaces the fixed defaults with OS-allocated ephemeral ports per run, prints the chosen
ports, verifies that each run's own `next start` child owns its port before probing HTTP (retrying
with a fresh ephemeral port if a concurrent process grabs the port in the probe-to-bind window), and
refuses to talk to any pre-existing server.

## 1. Reading of the acceptance criteria

1. **"Starting the design-system check from two worktrees at the same time, both complete and
   pass."** Two independent invocations of `pnpm design-system:check`, launched concurrently from two
   separate worktrees (this worktree and a temporary detached peer worktree built from the same
   commit), both run to completion with exit code `0`, pass every Playwright test (`230 passed` each
   on current `main`), and use four distinct ports (two per run).
2. **"Each run uses ports that were free when it started, and the ports it used are printed in its
   output."** When `DESIGN_SYSTEM_APP_PORT` and `DESIGN_SYSTEM_PROD_PORT` are unset (the default),
   `design-system-check.mjs` asks the OS for two distinct free ports by binding temporary TCP probe
   servers on `0.0.0.0:0` (holding both probes open simultaneously so the kernel cannot recycle the
   first port for the second, and skipping WHATWG/Next.js reserved ports). Once both `next start`
   children have bound and passed readiness checks, the script writes the actual ports used to stdout
   in a clear line:
   `design-system-check: using app port <appPort>, prod port <prodPort>`.
   That line appears before Docker runs, so it is always visible in logs whether the Playwright run
   passes or fails.
3. **"A run never talks to a server started by another run (checked by a test or script that holds
   the old fixed ports and shows the check still passes)."** Proven at two levels:
   - **Unit proof (`design-system-check.test.mjs`):**
     - `startVerifiedServer` gates HTTP readiness probing on the spawned child emitting its listening
       signal (`Ready in`) while remaining alive. In a simulated TOCTOU race where a decoy HTTP
       server already serves `200` on the candidate port and the spawned child fails with
       `EADDRINUSE`, the decoy server receives `0` HTTP requests, the auto-pick path retries on a
       fresh ephemeral port, and succeeds against its own child.
     - With an explicit port override (`DESIGN_SYSTEM_APP_PORT` / `DESIGN_SYSTEM_PROD_PORT`) aimed
       at an occupied port, `startVerifiedServer` refuses immediately (`0` HTTP requests to the
       existing server) and does not retry.
   - **End-to-end proof:** With decoy HTTP servers holding `0.0.0.0:3210` (answering `200`) and
     `0.0.0.0:3211` (answering `404`) and counting requests, `pnpm design-system:check` completes
     with exit code `0`, prints chosen ports other than `3210` and `3211`, and both decoy servers
     record `0` requests.
4. **"The check still passes when run alone."** Running `pnpm design-system:check` (and full
   `pnpm build:local`) alone in this worktree exits `0`, prints the chosen ports, passes every test
   in the design-system suite, and leaves no stray `next start` child processes behind after exit.

## 2. Design, files to change, and tests

### Design summary (`apps/web/scripts/design-system-check.mjs`)

- **Remove fixed defaults** `DEFAULT_APP_PORT = 3210` and `DEFAULT_PROD_PORT = 3211`.
- **Optional explicit overrides (`parseExplicitPort(raw, name)`):** If `DESIGN_SYSTEM_APP_PORT` or
  `DESIGN_SYSTEM_PROD_PORT` is unset or `""`, return `{ ok: true, port: null }` (auto-pick). If set,
  require a base-10 integer in `1..65535`; return `{ ok: false, error }` otherwise. If both are
  explicitly set to the same port, fail fast before starting servers.
- **OS ephemeral allocation (`allocateFreePorts(count, { host = "0.0.0.0", exclude = new Set(), maxAttempts = 20 })`):**
  Bind `node:net` probe servers to `{ host, port: 0 }`, holding all probe servers open until `count`
  distinct ports are collected that are not in `exclude` and not in `isReservedPort(port)` (`port <=
1024` or in the 17 WHATWG/Next.js reserved ports `>= 1024` from
  `next/dist/lib/helpers/get-reserved-port.js`: `1719, 1720, 1723, 2049, 3659, 4045, 5060, 5061,
6000, 6566, 6665, 6666, 6667, 6668, 6669, 6697, 10080`). Close all probe servers cleanly in
  `finally` and return the ports.
- **Child-owned startup + TOCTOU retry (`startVerifiedServer(...)`):**
  - Functional-first return shape: `{ ok: true, port, server } | { ok: false, port, reason, message }`.
  - For an explicit override (`port !== null`): refuse immediately if `await isPortInUse(port)` is
    true (`0` HTTP requests sent); run at most 1 attempt.
  - For auto-picked ports (`port === null`): allocate a free port (or use an `initialPort` reserved
    from `allocateFreePorts(2)`), add it to the run's shared `claimedPorts` set, and allow up to
    `MAX_PORT_ATTEMPTS = 5` attempts if the child exits with `EADDRINUSE` before becoming ready.
  - **Child-ownership gate:** After spawning the child, wait for the child's own stdout to emit
    `readyPattern` (default `/Ready in\b/`, emitted by `next/dist/server/lib/start-server.js` strictly
    inside `server.on('listening')` after the kernel grants `0.0.0.0:<port>` exclusively to that
    PID) while racing against child `exit`/`error` and `readyTimeoutMs`. Only after the child
    confirms listening does the script poll `http://127.0.0.1:${port}/design-system` for
    `expectedStatus` (`200` for app, `404` for prod), still aborting immediately if the child exits.
  - Track every spawned child in a `runningServers` set (removed on exit) so `stop()` (`exit`,
    `SIGINT`, `SIGTERM`, and `finally`) kills every live child cleanly on any exit path, including
    mid-startup failures.
- **Port logging (`formatPortsMessage(appPort, prodPort)`):** Print
  `design-system-check: using app port ${appPort}, prod port ${prodPort}` to stdout once both
  servers are verified ready, then pass `appPort` and `prodPort` to `buildDockerArgs()` (which
  already injects `DESIGN_SYSTEM_BASE_URL` and `DESIGN_SYSTEM_PROD_BASE_URL`).

### Files to add or change

| File                                                | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | How tests fail on the old code                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/scripts/design-system-check.mjs`          | Remove `DEFAULT_APP_PORT`/`DEFAULT_PROD_PORT`; add and export `isReservedPort`, `parseExplicitPort`, `allocateFreePorts`, `formatPortsMessage`, `startVerifiedServer`; wire `main()` to allocate two distinct free ports (unless overridden), verify child-owned startup with `EADDRINUSE` retry on auto-pick, probe `127.0.0.1`, and print chosen ports to stdout.                                                                                                                                                                                                                                       | n/a (implementation)                                                                                                                                                                                                                                                                                                                             |
| `apps/web/scripts/design-system-check.test.mjs`     | Add `// @vitest-environment node` at top; keep all existing `playwrightImage`, `buildDockerArgs`, and `@playwright/test` pin tests; add tests for `parseExplicitPort`, `isReservedPort`, `allocateFreePorts` (distinctness, exclusion, occupied `3210`/`3211` or busy ports, probe sockets closed), `formatPortsMessage`, and `startVerifiedServer` (explicit busy port refused with 0 decoy hits; auto-pick TOCTOU `EADDRINUSE` retries on a fresh port with 0 decoy hits; non-`EADDRINUSE` crash fails immediately without retry; child exit during HTTP probe fails without accepting another server). | Old module does not export `parseExplicitPort`, `isReservedPort`, `allocateFreePorts`, `formatPortsMessage`, or `startVerifiedServer` (imports are `undefined` and throw); old `main()` hardcodes `3210`/`3211`, fails when `3210` is occupied, prints no port line, and `waitFor()` polls `localhost:<port>` without verifying child ownership. |
| `docs/architecture/design-system.md`                | Update §10 ("The check") to document per-run OS port allocation, the printed ports line, concurrent-worktree safety, and optional `DESIGN_SYSTEM_APP_PORT` / `DESIGN_SYSTEM_PROD_PORT` overrides.                                                                                                                                                                                                                                                                                                                                                                                                         | n/a (doc)                                                                                                                                                                                                                                                                                                                                        |
| `.changeset/icr-258-design-system-dynamic-ports.md` | Add `@idcr/web` `patch` changeset describing the dynamic port allocation fix.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | n/a (changeset)                                                                                                                                                                                                                                                                                                                                  |

No changes to `apps/web/playwright.design-system.config.ts`, `apps/web/e2e/design-system/*`,
`package.json`, `apps/web/package.json`, `yoke.config.json`, or any Next.js runtime route.

### Red-proof summary

1. **Unit red proof (`apps/web/scripts/design-system-check.test.mjs`):** Running Vitest on the new
   test file against base `apps/web/scripts/design-system-check.mjs` fails on all new suites
   (`parseExplicitPort`, `isReservedPort`, `allocateFreePorts`, `formatPortsMessage`,
   `startVerifiedServer`).
2. **Behavioural red proof (AC 3 on base):** Holding `3210` and `3211` with decoy listeners and
   running base `design-system-check.mjs` fails immediately with
   `design-system-check: port 3210 is already in use`.

## Assumptions

1. **`DESIGN_SYSTEM_APP_PORT` and `DESIGN_SYSTEM_PROD_PORT` remain supported as optional explicit
   overrides.** When unset (or empty string), free OS ports are allocated automatically; when set,
   the script validates the port number, requires the two ports to differ, refuses to start if
   already in use, and never retries onto another port. Source: existing
   `apps/web/scripts/design-system-check.mjs` lines 157–168 and AC 2 / AC 3.
2. **Probing uses `0.0.0.0` and readiness checks use `http://127.0.0.1:<port>/design-system`.**
   `next start` binds `-H 0.0.0.0` (IPv4 wildcard) and Docker connects over IPv4 via
   `host.docker.internal:host-gateway`. Using `0.0.0.0` for port allocation and `127.0.0.1` for HTTP
   readiness checks eliminates IPv4/IPv6 `localhost` mismatch. Source:
   `apps/web/scripts/design-system-check.mjs` lines 48, 84, 121.
3. **Child listening confirmation uses Next.js's `Ready in` stdout marker plus child-liveness
   monitoring.** In Next.js 16.4.5 (`next/dist/server/lib/start-server.js:259–303`), `Ready in` is
   logged exclusively inside `server.on('listening')` after `0.0.0.0:<port>` is bound by that child,
   while `EADDRINUSE` exits 1 immediately without logging it. Gating HTTP polling on that marker
   closes the TOCTOU window where another run's server could answer HTTP `200` before our child
   reaches `listen()`. Source: AC 3 and `apps/web/node_modules/next/dist/server/lib/start-server.js`.
4. **`apps/web/playwright.design-system.config.ts` keeps its `DESIGN_SYSTEM_BASE_URL` fallback.**
   `design-system-check.mjs` always injects both `DESIGN_SYSTEM_BASE_URL` and
   `DESIGN_SYSTEM_PROD_BASE_URL` into Docker; the config fallback is only parsed by non-wrapper
   invocations such as `playwright test --list`. Source: `apps/web/playwright.design-system.config.ts:23`
   and `apps/web/scripts/design-system-check.mjs:53–56`.
5. **Vitest test environment for `design-system-check.test.mjs` is Node (`// @vitest-environment node`).**
   `apps/web/vitest.config.ts` defaults to `jsdom`; real TCP sockets, `child_process`, and `fetch`
   require the Node environment. Source: `docs/product/owner-brief.md` (ICR-241 lesson) and
   `apps/web/vitest.config.ts`.
6. **An `@idcr/web` `patch` changeset is included.** Commit type is `fix` under `@idcr/web`. Source:
   `docs/architecture/versioning.md` and `owner-brief-pending.md` (ICR-257 ruling, 2026-12-12).
7. **Concurrent two-worktree end-to-end proof (AC 1) uses a temporary detached worktree under
   `/tmp/yoke-1000/ICR-258-peer`**, removed with `git worktree remove --force` after the test so the
   main checkout and any other ticket's worktree are never touched. Source: AC 1 and yoke autonomous
   runner isolation rules.
8. **`yoke.config.json` (`risk.testPaths`) is not modified.** Although `apps/web/scripts/*.test.mjs`
   is omitted from `risk.testPaths`, Vitest runs it under `pnpm test:local`, and `yoke.config.json`
   is both out of scope and a sensitive path. Source: ticket out-of-scope section and
   `yoke.config.json`.

## Documents to update

- `docs/architecture/design-system.md` §10 ("The check"): document that `pnpm design-system:check`
  asks the OS for two free ports on each run and prints them in its output so concurrent runs from
  multiple worktrees do not collide, while still accepting optional `DESIGN_SYSTEM_APP_PORT` /
  `DESIGN_SYSTEM_PROD_PORT` overrides.
- Checked `docs/architecture/local-checks.md`: makes no claims about fixed ports `3210`/`3211`, so
  no edit is required.
- Historical ticket specs (`tasks/specs/ICR-251-*`, `ICR-257-*`, `ICR-261-*`, `ICR-262-*`) are left
  untouched as historical records.

## Production steps

### At release time

None.

### Not at release time

None.
