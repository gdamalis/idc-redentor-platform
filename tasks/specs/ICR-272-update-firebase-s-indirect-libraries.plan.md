# ICR-272: Plan

Spec: [`ICR-272-update-firebase-s-indirect-libraries.md`](./ICR-272-update-firebase-s-indirect-libraries.md).
Run everything from the worktree root.

## Checkpoint 1: patched versions

- **Files:** `package.json`, `pnpm-lock.yaml`.
- **Steps:**
  1. In `pnpm.overrides`, right after `"jwks-rsa>jose"`, add:

     ```json
     "@fastify/busboy": "^3.2.7",
     "@grpc/grpc-js": "^1.14.5",
     "fast-xml-parser": "^5.12.1",
     "protobufjs": "^7.6.6",
     "websocket-driver": "^0.8.3",
     ```

  2. Run `pnpm install --lockfile-only`, then `pnpm install --frozen-lockfile`. If a newer release has
     come out and the lockfile lands on it, pin the spec's locked versions, re-lock, restore the ranges
     and re-lock again.
  3. No documents and no changeset (see the spec). Record a lesson only if the work teaches one;
     otherwise report `nothing learned`.

- **Verify:**
  - AC1: the command below lists only `@fastify/busboy@3.2.7`, `@grpc/grpc-js@1.14.7`,
    `fast-xml-parser@5.12.2`, `protobufjs@7.6.6` and `websocket-driver@0.8.3`. On the base it lists the
    old versions, with two of `@grpc/grpc-js`.

    ```sh
    sed -n '/^packages:/,/^snapshots:/p' pnpm-lock.yaml |
      grep -E "^  '?(@fastify/busboy|@grpc/grpc-js|fast-xml-parser|protobufjs|websocket-driver)@"
    ```

  - Nothing else moved: `git diff 3c66187 -- pnpm-lock.yaml` shows only the movements in the spec.
  - The packages work with their parents: run the probe below, with and without
    `--no-experimental-require-module`. Both runs must exit 0.
  - AC2: confirm there is no `.env` or `.env.local` in `apps/admin` or `apps/web` and that
    `env | grep FIREBASE` prints nothing. Then run `pnpm type-check`, `pnpm lint`, `pnpm test:local`
    and `pnpm build:local`, one at a time.
  - Browser bundle: after the build, the first command finds nothing and the second, the control, finds
    at least one file.

    ```sh
    grep -rlE 'Sec-WebSocket-Key|grpc\.max_receive_message_length|XMLParser|faye-websocket' \
      apps/admin/.next/static
    grep -rl 'identitytoolkit.googleapis.com' apps/admin/.next/static
    ```

  - End-to-end: no new browser test, since no user flow changes; the sign-in QA below covers it.

- **Commit:** `chore(ICR-272): update firebase indirect libraries to patched versions`

### The probe

`node /tmp/claude-1000/s/028041103149/scratchpad/tools/firebase-probe.cjs <worktree root>`

It is a one-off script and is not committed. It uses no network beyond 127.0.0.1 and a made-up key. If
the file is gone, rewrite it to do the following with the installed packages, resolving each one from
its real parent:

1. Load the four Firebase modules, check that none of the five packages was loaded, and sign a custom
   token with `firebase-admin/auth`.
2. Echo a 100,000-character message through `faye-websocket` and close with code 1000.
3. Run a `firebase/firestore` transaction (one read, one write) against a local `@grpc/grpc-js` server.
4. Fetch a multipart response with the `HttpClient` of `firebase-admin/lib/utils/api-request.js`.
5. Load `firebase-admin/storage` and `firebase-admin/firestore`, and parse a small XML document with
   the `fast-xml-parser` that storage uses.

## Before the merge: admin preview (AC3)

On the `idc-redentor-admin` preview of the final commit, with the standing QA account: sign in through
the login page, open several pages from the menu, sign out, and confirm that `/es-AR` redirects to the
login page. No invites, no user changes. Signing out ends every session of that account, so do not run
this while another run, such as ICR-277, is using it.

## If `main` moves before the merge

ICR-277 (remove SendGrid) changes the same two files. Bring in the new `main`, take its
`pnpm-lock.yaml` whole, keep the five overrides, and repeat checkpoint 1 with the new `main` commit in
place of `3c66187`. Do not merge the lockfile by hand. Then repeat the reviews and the preview QA.

## After the merge

- **AC3:** the same walk on `https://staging.ministerio.idcredentor.org`, once it serves the merged
  commit.
- **AC4:** once GitHub has rescanned `main`, this prints `fixed` for all 20:

  ```sh
  for n in 142 205 206 213 214 219 255 263 264 287 288 289 291 292 293 294 298 299 300 301; do
    gh api "repos/{owner}/{repo}/dependabot/alerts/$n" --jq '"\(.number) \(.state)"'
  done
  ```

  If one stays open, find out why before dismissing it with a written reason.
