# ICR-271: Plan

Spec: [`ICR-271-update-the-email-library-s.md`](./ICR-271-update-the-email-library-s.md). Run
everything from the worktree root.

## Checkpoint 1: patched HTTP client and a transport test

- **Files:** `package.json`, `pnpm-lock.yaml`,
  `apps/web/src/service/mailing/sendgrid.transport.test.ts`.
- **Steps:**
  1. Write the test from the spec and run it on the old versions; it must pass. Three traps:
     - Start the file with `// @vitest-environment node`. Under the default jsdom, `axios` uses
       `XMLHttpRequest` instead of the Node path production uses, and the test fails.
     - Set the client's `baseUrl` to the local server after `createSendGridAdapter()`, because
       `setApiKey` resets it. `sgMail.client` exists at runtime but not in the types, so give it a
       narrow interface. Do not import `@sendgrid/client`: it is not a direct dependency.
     - Stub `NO_PROXY` and `no_proxy` to `127.0.0.1`, and close the server after each test.
  2. In `pnpm.overrides`, set `axios` to `^1.22.0` and `follow-redirects` to `^1.16.2`.
  3. Run `pnpm install --lockfile-only`, then `pnpm install --frozen-lockfile`. If a newer release
     has come out and the lockfile lands on it, pin the spec's locked versions, re-lock, restore the
     ranges and re-lock again.
  4. No documents and no changeset (see the spec). Record a lesson only if the work teaches one;
     otherwise report `nothing learned`.
- **Verify:**
  - AC1: `grep -nE "^  (axios|follow-redirects)@" pnpm-lock.yaml` lists only `axios@1.23.0` and
    `follow-redirects@1.16.3`; on the base it lists 1.18.1 and 1.16.0.
  - Nothing else moved: in `git diff 0bc3c58 -- pnpm-lock.yaml`, the only other package change is
    `proxy-from-env` 2.1.0, removed.
  - AC2: `pnpm --filter @idcr/web exec vitest run src/service/mailing`, then `pnpm type-check`,
    `pnpm lint`, `pnpm test:local` and `pnpm build:local`, one at a time.
  - End-to-end: no browser test, since no user flow changes; the transport test covers the send.
- **Commit:** `chore(ICR-271): update axios and follow-redirects to patched versions`

## After the merge (AC4)

`gh api repos/{owner}/{repo}/dependabot/alerts/<n> --jq .state` returns `fixed` for the 17 alerts in
the spec, once GitHub has rescanned `main`.
