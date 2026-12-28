# ICR-272: Update Firebase's indirect libraries

Moves five transitive packages behind `firebase` and `firebase-admin` to patched versions with root
overrides. No app code, direct dependency or test file changes. Plan:
[`ICR-272-update-firebase-s-indirect-libraries.plan.md`](./ICR-272-update-firebase-s-indirect-libraries.plan.md).

## Acceptance criteria, as read

1. **"The versions listed above, or newer, are the only ones in `pnpm-lock.yaml`."** Every lockfile
   entry of the five packages is at or above the ticket's version. For `@grpc/grpc-js` the two lines
   become one, at 1.14.5 or newer. Proven by the listing command in the plan.
2. **"The four local checks pass, including the offline build with blank Firebase variables."**
   `pnpm type-check`, `pnpm lint`, `pnpm test:local` and `pnpm build:local` pass on the final commit,
   with no `.env` file in the worktree and no Firebase variable in the shell.
3. **"Staging admin sign-in, page navigation and sign-out work with the standing QA account."**
   Checked twice: before the merge on the admin preview, and after it on
   `staging.ministerio.idcredentor.org`, which is the proof the criterion asks for. No invites and no
   user changes.
4. **"The 20 alerts are closed after the merge, or dismissed with a written reason."** Provable only
   after the merge. No dismissal is expected, because every vulnerable range is left:

| Package            | Alerts                                 | Highest fix asked for | Locked after |
| ------------------ | -------------------------------------- | --------------------- | ------------ |
| `websocket-driver` | 287, 288, 289, 291, 292, 294, 298, 299 | 0.8.3 (298, 299)      | 0.8.3        |
| `@grpc/grpc-js`    | 213, 214 (1.9 line), 205, 206 (1.14)   | 1.13.6 and 1.14.5     | 1.14.7       |
| `@fastify/busboy`  | 219, 263, 264                          | 3.2.2 (264)           | 3.2.7        |
| `fast-xml-parser`  | 142, 255, 293                          | 5.12.1 (293)          | 5.12.2       |
| `protobufjs`       | 300, 301                               | 7.6.6                 | 7.6.6        |

## Mechanism: one root override per package

Added to `pnpm.overrides` in the root `package.json`:

| Override           | Range     | Parents and what they declare                             |
| ------------------ | --------- | --------------------------------------------------------- |
| `@fastify/busboy`  | `^3.2.7`  | `firebase-admin`: `^3.0.0`                                |
| `@grpc/grpc-js`    | `^1.14.5` | `@firebase/firestore`: `~1.9.0`; `google-gax`: `^1.12.6`  |
| `fast-xml-parser`  | `^5.12.1` | `@google-cloud/storage`: `^5.3.4`                         |
| `protobufjs`       | `^7.6.6`  | Firestore, `google-gax`, `@grpc/proto-loader`: all `^7.x` |
| `websocket-driver` | `^0.8.3`  | `faye-websocket`: `>=0.5.1`                               |

- **Overrides, not a refresh.** The ticket suggests a refresh first and an override only where a parent
  pins. Only `@firebase/firestore` pins, but a refresh leaves nothing in `package.json` to stop a later
  re-lock from going back, and ICR-277 may re-lock the same file this week. Overrides are also the
  repo's habit. The locked versions are the same either way: with only a Firestore
  override, a scratch re-lock kept all of them. A plain
  `pnpm update --depth Infinity` was rejected: it also moved unrelated packages such as `ajv` and
  `schema-utils`.
- **The ranges are security floors**, as in ICR-271. The `@fastify/busboy` floor is above the ticket's
  3.2.2 because its maintainers fixed five more advisories in 3.2.6 and 3.2.7, which Dependabot does
  not list yet.
- **One `@grpc/grpc-js` for both parents.** A scoped override for `@firebase/firestore` resolves to the
  same 1.14.7 and leaves `google-gax` without a floor. 1.13.7 for Firestore alone would keep two copies
  for no gain.
- **No Firebase upgrade does this for us.** `firebase` 12.19.0 still asks for `@grpc/grpc-js` `~1.9.0`.
  The first release that moves is 13.5.0, a major version, which the ticket excludes.

### Forcing Firestore outside its declared range

The apps do not import Firestore, so this cannot affect them today. It is still safe if they start to:

- Firestore 4.16.0 uses only `loadPackageDefinition`, `Metadata`, `credentials.createSsl`,
  `credentials.createInsecure` and basic stream calls. The changelogs from 1.10 to 1.14 remove none of
  these; their breaking changes are in the `experimental` namespace.
- Google made the same move: `@firebase/firestore` 4.21.0 asks for `~1.14.7` and uses the same calls.
- In a scratch install, a real Firestore transaction against a local gRPC server passed on 1.14.7.

`websocket-driver` 0.8 turns off the old `draft75` and `draft76` protocols by default and tightens
size limits. `faye-websocket` uses the modern protocol, and an echo through both passed.

## Expected lockfile movements

From a scratch re-lock of base `3c66187`; a second re-lock changed nothing.

| Package                | From           | To     | Why                                |
| ---------------------- | -------------- | ------ | ---------------------------------- |
| `@fastify/busboy`      | 3.2.0          | 3.2.7  | override                           |
| `@grpc/grpc-js`        | 1.9.16, 1.14.4 | 1.14.7 | override                           |
| `fast-xml-parser`      | 5.10.0         | 5.12.2 | override                           |
| `protobufjs`           | 7.6.5          | 7.6.6  | override                           |
| `websocket-driver`     | 0.7.5          | 0.8.3  | override                           |
| `@nodable/entities`    | 2.2.0          | 3.1.0  | `fast-xml-parser` needs `^3.1.0`   |
| `fast-xml-builder`     | 1.3.0          | 1.3.4  | `fast-xml-parser` needs `^1.3.4`   |
| `is-unsafe`            | 2.0.0          | 2.0.4  | `fast-xml-parser` needs `^2.0.4`   |
| `strnum`               | 2.4.1          | 2.5.1  | `fast-xml-parser` needs `^2.5.1`   |
| `xml-naming`           | 0.3.0          | 0.3.1  | `fast-xml-parser` needs `^0.3.1`   |
| `websocket-extensions` | 0.1.4          | 0.3.0  | `websocket-driver` needs `>=0.2.0` |

Besides the `overrides` block and the parents' references to these versions, only these lines change:

- `websocket-driver` points at `safe-buffer` 5.2.1 instead of 5.1.2, and `protobufjs` at `@types/node`
  24.19.5 instead of 24.13.3. All four versions are already in the lockfile and stay there.
- `@grpc/grpc-js`, `@grpc/proto-loader` 0.8.1, `@js-sdsl/ordered-map` and `safe-buffer` 5.2.1 lose
  their `optional` mark, because a non-optional parent now uses them.

Any other movement is a defect.

## Where these packages run

- **Browser:** none of them is in the admin app's browser bundle. A scratch build with blank variables
  had no trace of them in `.next/static`, while Firebase Auth was found there.
- **Server:** the four Firebase modules we import load none of them. Only `@fastify/busboy` is copied
  into the admin's server functions. `firebase-admin` loads it when a response is multipart, which our
  sign-in calls do not use.
- **Website:** `apps/web` depends on none of them.

## Files and tests

- `package.json`: the five overrides.
- `pnpm-lock.yaml`: re-locked.

**No test is added.** `admin.test.ts` and `client.test.ts` already import the real four modules with
blank variables, and `jose-cjs-interop.test.ts` guards the one chain that has broken in production. A
version assertion would only repeat the override. A Firestore or WebSocket test would guard code the
apps never call. The proof is a one-off probe with the real packages, described in the plan. It passed
on the old and the new lockfile, also with `require()` of ES modules turned off, the condition that
once broke sign-in on Vercel. The red proof is the AC1 command, which finds the old versions on the
base.

## Assumptions

- Overrides for all five packages fit the ticket, although its approach prefers a refresh first.
  Source: the approach is guidance, no criterion names a mechanism, and the repo uses root overrides
  as floors.
- `fast-xml-parser` 5.12.2, released 2026-12-24, is accepted over 5.12.1. Source: its changelog lists
  only raised dependency floors.
- Other open alerts, such as `undici` and `fast-uri`, are out of scope. Source: the ticket names its
  20 alerts.
- No changeset. Source: `docs/architecture/versioning.md`, `chore` row.
- The change is treated as sensitive. Source: `risk.sensitivePaths` covers `package.json` and
  `pnpm-lock.yaml`.
- QA targets the admin app explicitly. Source: `qa.apps` routes by app folder, and only root files
  change here.

## Documents to update

None.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

This change preserves behaviour: admin sign-in, session checks and sign-out must not change.
