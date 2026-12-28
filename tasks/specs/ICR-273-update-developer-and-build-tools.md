# ICR-273: Update developer and build tools

Moves the packages behind 68 open security alerts to patched versions, with root overrides and a Vitest
patch update. No app code or test changes. No alert needs a dismissal. Plan:
[`ICR-273-update-developer-and-build-tools.plan.md`](./ICR-273-update-developer-and-build-tools.plan.md).

## Acceptance criteria, as read

1. **"Each of the 66 alerts is closed, or dismissed on GitHub with a reason that says why it does not
   apply."** The ticket's comments add alerts 306 (`semver`) and 309 (`@vitest/mocker`), so the set is
   **68**. Before the merge: no locked version falls in any open alert's range (68 match on the base).
   After it: GitHub shows all 68 as `fixed`.
2. **"`vite` is at 8.1.7 or newer and `cross-spawn` at 7.1.1 or newer."** The lockfile holds only
   `vite` 8.1.7 and `cross-spawn` 7.1.2.
3. **"`vitest`, `@vitest/mocker` and `@vitest/coverage-v8` share one version."** All three are at 4.1.12,
   the only version of each in the lockfile.
4. **"The four local checks pass, with no design-system screenshot baseline changed."** `pnpm type-check`,
   `pnpm lint`, `pnpm test:local` and `pnpm build:local` pass on the final commit, and the pull request
   changes no PNG file.

## Mechanism

Every package gets a root override as a security floor, as ruled in ICR-272: a refresh alone leaves
nothing to stop a later re-lock from going back. Overrides also avoid `pnpm update`, which moves
unrelated packages such as `ajv`.

| Override                         | Range      | Locked  | Alerts                                               |
| -------------------------------- | ---------- | ------- | ---------------------------------------------------- |
| `undici@>=7` (raised)            | `^7.30.4`  | 7.30.5  | 162-166, 192-201, 238, 239, 249-253, 271             |
| `js-yaml` (raised)               | `^4.3.3`   | 4.3.3   | 148, 170, 191                                        |
| `@humanfs/node`                  | `^0.16.8`  | 0.16.8  | 178                                                  |
| `brace-expansion@<2`             | `^1.1.21`  | 1.1.22  | 146, 227                                             |
| `browserslist`                   | `^4.28.7`  | 4.30.0  | 181, 182                                             |
| `cross-spawn`                    | `^7.1.1`   | 7.1.2   | 285, 295, 296                                        |
| `es-toolkit`                     | `^1.53.1`  | 1.54.0  | 304                                                  |
| `fast-uri`                       | `^3.1.9`   | 3.1.9   | 143, 144, 168, 176, 179, 180, 243-245, 256           |
| `glob@>=9 <15`                   | `^14.0.9`  | 14.0.9  | 283, 284                                             |
| `minimatch@>=9 <12`              | `^11.0.25` | 11.0.25 | 276, 286, and 70, 147, 161, 175, 220-222 (see below) |
| `parse5`                         | `^8.1.1`   | 8.1.1   | 305                                                  |
| `semver@<7`                      | `^6.3.2`   | 6.3.2   | 303                                                  |
| `semver@>=7`                     | `^7.8.6`   | 7.8.6   | 306                                                  |
| `source-map-js`                  | `^1.2.2`   | 1.3.0   | 226                                                  |
| `vite`                           | `~8.1.7`   | 8.1.7   | 231-235, 302                                         |
| none: `vitest` and `coverage-v8` | `^4.1.12`  | 4.1.12  | 236, 309                                             |

- **Replaced entry:** `minimatch@>=9 <10` goes, because `minimatch@>=9 <12` covers it. `minimatch@<4` stays.
- **Scoping by major** is used where two majors are locked (`semver`, `brace-expansion`, `minimatch`,
  `undici`) and for the two forced majors, so that a future `glob` 15 is not pulled down.
- **`brace-expansion` 2 leaves the lockfile.** Only `minimatch` 9 used it, so its seven alerts close with
  the `minimatch` override. `brace-expansion` 5.1.6 stays and has no alert.
- **Vitest needs no override**: its ranges in the four `package.json` files move from `^4.1.11`, and
  `@vitest/coverage-v8` from `^4.1.9`. Vitest pins the mocker to its own version.

### Floors checked against every published advisory

Each floor above, and each new or moved locked version, was checked against GitHub's advisory database and
against the advisories the maintainers publish in their own repositories. The second list is ahead:
GitHub imported one `minimatch` advisory four days after its maintainer published it. As with
`@fastify/busboy` in ICR-272, the floors follow the maintainers:

| Floor       | Why it is above the open alerts' fix                                                      |
| ----------- | ----------------------------------------------------------------------------------------- |
| `minimatch` | Six later advisories, the last fixed in 11.0.25. GitHub lists GHSA-3924-r96c-gp9w so far. |
| `undici`    | Thirteen advisories, seven of them high, published on 2026-12-04, fixed in 7.30.4.        |
| `js-yaml`   | GHSA-2xrw-5p2q-h55j, high, fixed in 4.3.3.                                                |
| `glob`      | GHSA-hp5p-9wvv-f553 and GHSA-c2rc-mfgr-7g6v, both low, fixed in 14.0.8 and 14.0.9.        |

No floor or locked version in this change has an advisory in GitHub's database. **One gap remains in the
maintainers' list:** `glob` 14.0.9 has two low advisories fixed only in `glob` 15, GHSA-w4g8-mp59-hhc3 and
GHSA-ph72-6qx5-m2gq. Today's 10.5.0 and 13.0.7 have both too. They concern custom ignore objects and the
`includeChildMatches` option, which our parents do not use; the first also lets `glob` read, but not
return, ignored folders. `glob` 15 is one more major away and had 17 releases in four weeks, so it is not
forced for these. GitHub may open low alerts for them later.

### `glob` and `minimatch`: forced, all four alerts

No version inside the parents' ranges is patched. Forcing them works, so nothing is dismissed. Tested on
the base and on the new lockfile, on Node 24.14.1 and 22.13.1, also with `require()` of ES modules
turned off. The results were identical:

| Parent                                         | What was run                                                                                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sentry's two bundler plugin copies (`glob` 13) | Picking bundles for upload with Sentry's own ignore list, and deleting browser source maps. Same files each time; no map left, nothing else gone. |
| `rimraf` 5 (`glob` 10)                         | Async, sync and command-line deletion by pattern. Same files left.                                                                                |
| `typescript-estree` 8.48 (`minimatch` 9)       | Its only `minimatch` call, with five patterns, matching and not. Same answers.                                                                    |
| ESLint over the four workspaces                | 951 files, the same two warnings.                                                                                                                 |

The Sentry step matters most: if its pattern matched nothing, our source maps would become public. The
packages' own newer releases point the same way: `typescript-estree` 8.78 asks for `minimatch` `^11.0.1`,
and `rimraf` 6.1.6 for a newer `glob` still.

**If a check fails and the forced majors must come out**, dismiss the four alerts as "vulnerable code is
not actually used" with these texts (GitHub allows 280 characters):

- **283:** `Needs attacker-chosen ignore patterns. Only Sentry's build plugins use glob 13; their patterns are
fixed by @sentry/nextjs, and our Turbopack build passes no ignore list to glob. Build time only.`
- **284:** `Needs a glob walk with an abort signal. glob 10 comes only from rimraf 5, which gaxios and
google-gax list as a dependency but never load. No code of ours calls either.`
- **276:** `Needs attacker-chosen patterns. Ours come from Sentry's build plugin (fixed) and the ESLint
parser's allowDefaultProject option, which we do not set. Nothing reads a pattern from a request.`
- **286:** `Concerns minimatch.escape() on untrusted text. No parent calls it: glob only re-exports it, and
typescript-estree uses only minimatch(). Build and lint time only.`

### `minimatch`: 11.0.25, three days old

`minimatch` had 15 releases from 2026-12-17 to 2026-12-27 (11.0.14 to 11.0.28), and its helper
`@isaacs/nonrecursive-glob-match` went from 1.1.0 to 1.1.13. The run did three things:

- **Security limits:** memory kept by the shared pattern cache (GHSA-x3pc-7mcg-p4r2 in 11.0.14,
  GHSA-69rp-mmxg-f33g in 11.0.23), slow compiling (GHSA-p9q2-3w37-w9wr in 11.0.25), and unbounded matching
  work in the helper (GHSA-5r2g-5pfx-4x5m in 1.1.4, GHSA-5prq-qm3m-j776 in 1.1.13).
- **Build and publishing:** TypeScript 7, a new bundler and signed publishing.
- **Edge cases:** Windows paths, `.` and `..`, unusual brace patterns. None matters to our parents.

| Candidate        | Published  | Maintainers' advisories                              |
| ---------------- | ---------- | ---------------------------------------------------- |
| 11.0.13 + 1.1.0  | 2026-12-12 | four, all medium: three listed above plus the helper |
| 11.0.25 + 1.1.13 | 2026-12-25 | none                                                 |
| 11.0.28 + 1.1.13 | 2026-12-27 | none                                                 |

**Choice: 11.0.25.** The settled 11.0.13 loses something we need: its advisories start at 11.0, so moving
to it would bring in medium advisories that today's 9.0.9 and 10.2.6 do not have, and new alerts once
GitHub imports them. Our parents do not reach that code, but closing alerts is the point of this ticket.
11.0.25 is the oldest release without an advisory; 11.0.26 to 11.0.28 add only edge-case fixes and changes to
how `.` and `..` match. The short exposure is offset by what was checked: both packages carry build
provenance and have no install scripts, and they run only at build and lint time.

Everything else that is new or moved was published on or before 2026-12-11. Under a week old on 2026-12-28:

| Package                           | Locked  | Published  |
| --------------------------------- | ------- | ---------- |
| `minimatch`                       | 11.0.25 | 2026-12-25 |
| `@isaacs/nonrecursive-glob-match` | 1.1.13  | 2026-12-25 |

`browserslist` 4.30.0 (2026-12-20) is already in the base lockfile.

### Vite: 8.1.7, not 8.4.6

- 8.1.7 is the lowest patched release and has no known advisory. Neither does 8.4.6, so the newer line buys
  no security here.
- 8.4.6 is three minors further, brings Rolldown 1.6 and was four days old. It changes things a test run
  touches: stack traces, decorators, and CSS files. 8.1.0 to 8.1.7 has nothing that affects us, and the
  full suite passed on it. 8.4.6 was not tested.
- The range is `~8.1.7` because `^8.1.7` also admits 8.2.0 to 8.2.4 and 8.3.0 to 8.3.6, which are
  vulnerable. The cost: moving to a later minor is a deliberate edit.
- **The override alone does not move Vite.** pnpm installs it as a peer and keeps the locked 8.0.16. The
  plan adds it as a direct dependency for one re-lock and removes it again. The result is stable.

## Expected lockfile movements

From a scratch re-lock of base `de50c6c`; a second re-lock changed nothing, and
`minimatch` stayed at 11.0.25 although 11.0.28 is out. "Production" means the
package is in the production dependency set of that app.

| Package                                                           | From                | To             | Production   |
| ----------------------------------------------------------------- | ------------------- | -------------- | ------------ |
| `fast-uri`                                                        | 3.1.2               | 3.1.9          | web          |
| `source-map-js`                                                   | 1.2.1, 1.3.0        | 1.3.0          | web, admin   |
| `glob`                                                            | 10.5.0, 13.0.7      | 14.0.9         | web, admin   |
| `minimatch` (3.1.5 stays)                                         | 9.0.9, 10.2.6       | 11.0.25        | web, admin   |
| `path-scurry`                                                     | 1.11.1, 2.0.2       | 3.0.3          | web, admin   |
| `@isaacs/nonrecursive-glob-match`                                 | new                 | 1.1.13         | web, admin   |
| `semver` (7.x)                                                    | 7.7.3, 7.8.5, 7.8.6 | 7.8.6          | admin        |
| `semver` (6.x)                                                    | 6.3.1, 6.3.2        | 6.3.2          | no           |
| `browserslist`                                                    | 4.28.0, 4.30.0      | 4.30.0         | admin        |
| `electron-to-chromium`                                            | 1.5.262, 1.5.513    | 1.5.513        | admin        |
| `node-releases`                                                   | 2.0.27, 2.0.70      | 2.0.70         | admin        |
| `update-browserslist-db`                                          | 1.1.4, 1.4.0        | 1.4.0          | admin        |
| `cross-spawn`                                                     | 7.0.6               | 7.1.2          | admin        |
| `brace-expansion` (5.1.6 stays)                                   | 1.1.12, 2.0.2       | 1.1.22         | 2.x in admin |
| `lru-cache` 10.4.3, `string-width` 5.1.2, `wrap-ansi` 8.1.0       | present             | gone           | admin        |
| `@isaacs/cliui`, `@pkgjs/parseargs`, `eastasianwidth`             | present             | gone           | admin        |
| `foreground-child`, `jackspeak`, `package-json-from-dist`         | present             | gone           | admin        |
| `undici` (6.29.1 stays)                                           | 7.28.0              | 7.30.5         | no           |
| `parse5`, `entities`                                              | 8.0.1, 8.0.0        | 8.1.1, 9.0.0   | no           |
| `js-yaml`, `es-toolkit`                                           | 4.2.0, 1.48.1       | 4.3.3, 1.54.0  | no           |
| `@humanfs/node`, `@humanfs/core`                                  | 0.16.7, 0.19.1      | 0.16.8, 0.19.2 | no           |
| `@humanfs/types`                                                  | new                 | 0.15.0         | no           |
| `vitest`; `@vitest/expect`, `mocker`, `runner`, `snapshot`, `spy` | 4.1.11              | 4.1.12         | no           |
| `@vitest/pretty-format`, `utils`                                  | 4.1.9, 4.1.11       | 4.1.12         | no           |
| `@vitest/coverage-v8`                                             | 4.1.9               | 4.1.12         | no           |
| `vite`                                                            | 8.0.16              | 8.1.7          | no           |
| `rolldown` and its 15 `@rolldown/binding-*`                       | 1.0.3               | 1.1.8          | no           |
| `@oxc-project/types`                                              | 0.133.0             | 0.139.0        | no           |
| `@napi-rs/wasm-runtime` (0.2.12 stays)                            | 1.3.0               | 1.1.6          | no           |
| `@emnapi/core` (1.10.0 stays)                                     | none                | 1.11.1         | no           |
| `@emnapi/runtime` (1.11.3 stays)                                  | 1.10.0              | 1.11.1         | no           |
| `@emnapi/wasi-threads` (1.2.1 stays)                              | none                | 1.2.2          | no           |

`@napi-rs/wasm-runtime` goes down because Rolldown's WebAssembly fallback pins it; Linux and macOS do
not install it. In the admin set, `ansi-regex` 6.2.2, `ansi-styles` 6.2.3, `balanced-match` 1.0.2,
`emoji-regex` 9.2.2, `signal-exit` 4.1.0 and `strip-ansi` 7.1.2 drop out, and `balanced-match` 4.0.4,
`brace-expansion` 5.1.6 and `lru-cache` 11.6.4 come in, with no change to the lockfile's versions.

Besides the `overrides` block and references to these versions, the coverage tool's helper points at
`@babel/parser` 7.29.21 and `@babel/types` 7.29.20, both already locked. Any other movement is a defect.

## What reaches visitors or the server

From fresh scratch builds of both lockfiles:

- **Browser: nothing changes.** The CSS files are byte-identical. The website's JavaScript is identical
  apart from the release id (the commit hash) and values each build randomises. In the admin, three
  files also differ in minified local names, at the same size; two builds of the unchanged base differ
  the same way, in five files.
- **Server: only `semver` ships**, going from 7.7.3 to 7.8.6. It is copied into the admin's server
  functions through `firebase-admin` and `jsonwebtoken`, so it is on the admin sign-in path. The website
  only loses a stray `package.json` of 7.7.3 from its server trace.
- **Build time only:** all the other production movements. None is in a server trace or bundle.
- **Screenshots:** all 238 design-system checks passed with no baseline changed.

## Node versions

Nothing needs a Node newer than 22.14.0. The strictest new ranges are Vite and Rolldown (`>=22.12.0`)
and `minimatch` (`>=22`). On Node 22.13.1 both apps built, and every test passed except
`apps/admin/src/lib/media/client-file.test.ts`, which fails there on the base too (ICR-278).

## One pull request, three commits

One pull request: the three groups share one lockfile and need the same checks and the same QA, and no
update broke a check. The commits run from safest to riskiest: test tools, then in-range tools, then the
forced `glob` and `minimatch`. Dropping the last commit leaves a complete, re-locked state in which only
alerts 276, 283, 284 and 286 remain. The merge squashes the commits, so afterwards the same step
means restoring checkpoint 2's override entries and re-locking.

## Files and tests

- `package.json`: the overrides above.
- `apps/web/package.json`, `apps/admin/package.json`, `packages/content/package.json`,
  `packages/ui/package.json`: the Vitest ranges.
- `pnpm-lock.yaml`: re-locked.

**No test is added.** A version assertion would repeat the overrides, and the existing suite, lint and
screenshots already run on every tool that moves. The red proof is the alert check in the plan: 68
matches on the base, 0 after. The one-off parents probe covers `glob` and `minimatch`.

## Assumptions

- The working set is 68 alerts, although criterion 1 says 66. Source: the ticket's comments.
- Overrides for all packages fit the ticket, although its approach mentions a refresh. Source: the
  ICR-272 ruling on root overrides as floors.
- Forcing two majors outside the parents' ranges is allowed. Source: the ticket asks to check the parent
  first and dismiss otherwise; the check passed.
- `minimatch` 11.0.25 and `@isaacs/nonrecursive-glob-match` 1.1.13, three days old, are accepted. Source:
  every older 11.x release has a maintainer's advisory, and ICR-272 accepted a release of the same age.
- Floors follow the maintainers' advisories, not only GitHub's list. Source: the ICR-272 ruling on
  `@fastify/busboy`.
- Older floors this ticket does not own stay as they are, although four admit versions with advisories:
  `handlebars`, `minimatch@<4`, `postcss` and `qs`. The locked `minimatch` 3.1.5 and `postcss` versions are
  patched, and the other two are not in the lockfile. `undici` 6.29.1 in the admin also stays; its
  maintainers fixed four advisories in 6.29.2. Source: none is among the 68 alerts.
- The remaining `pnpm audit` findings, `zod` 4.1.11 and `ajv` 6.12.6, are out of scope. Source: neither is
  among the 68 open alerts.
- No changeset. Source: `docs/architecture/versioning.md`, `chore` row.
- The change is treated as sensitive. Source: `risk.sensitivePaths` covers `package.json` and
  `pnpm-lock.yaml`.

## Documents to update

None.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

This change preserves behaviour: what visitors receive, admin sign-in, and the results of the tests, lint
and screenshots must not change.
