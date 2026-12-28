# ICR-273: Plan

Spec: [`ICR-273-update-developer-and-build-tools.md`](./ICR-273-update-developer-and-build-tools.md).
Run everything from the worktree root. `TOOLS` is
`/tmp/claude-1000/s/028041103149/scratchpad/tools273`; its scripts are one-off and not committed. If they
are gone, rewrite them from "The one-off scripts" below.

The checkpoints run in order, because all three change `package.json` and `pnpm-lock.yaml`. After each
one, `git diff de50c6c -- pnpm-lock.yaml` must show only movements from the spec. If a newer release has
come out and the lockfile lands on it, pin the spec's version, re-lock, restore the range and re-lock again.

## Checkpoint 1: test tools

- **Files:** root `package.json`, the four workspace `package.json` files, `pnpm-lock.yaml`.
- **Steps:**
  1. In the four workspaces set `vitest` to `^4.1.12`, and in `apps/web` also `@vitest/coverage-v8`.
  2. In `pnpm.overrides` set `undici@>=7` to `^7.30.4`. After `websocket-driver` add
     `"parse5": "^8.1.1"` and `"vite": "~8.1.7"`.
  3. For one re-lock only, add `"vite": "~8.1.7"` to `devDependencies` in the four workspaces and run
     `pnpm install --lockfile-only`. Remove those four lines and run it again.
  4. Run `pnpm install --frozen-lockfile`.
- **Verify:** `pnpm-lock.yaml` has no `vite@8.0.16`, no workspace lists `vite`, and `pnpm test` passes.
- **Commit:** `chore(ICR-273): update vitest, vite, undici and parse5 to patched versions`

## Checkpoint 2: lint, commit and build tools

- **Files:** root `package.json`, `pnpm-lock.yaml`.
- **Steps:** set `js-yaml` to `^4.3.3`. Add these after `websocket-driver`, keeping the new entries in
  alphabetical order, then run `pnpm install --lockfile-only` and `pnpm install --frozen-lockfile`:

  ```json
  "@humanfs/node": "^0.16.8",
  "brace-expansion@<2": "^1.1.21",
  "brace-expansion@>=2 <3": "^2.1.7",
  "browserslist": "^4.28.7",
  "cross-spawn": "^7.1.1",
  "es-toolkit": "^1.53.1",
  "fast-uri": "^3.1.9",
  "semver@<7": "^6.3.2",
  "semver@>=7": "^7.8.6",
  "source-map-js": "^1.2.2",
  ```

  `brace-expansion@>=2 <3` lasts until checkpoint 3. It keeps this commit complete on its own.

- **Verify:** `pnpm lint` passes, and the alert check lists only 276, 283, 284 and 286.
- **Commit:** `chore(ICR-273): update lint, commit and build tools to patched versions`

## Checkpoint 3: `glob` and `minimatch`

- **Files:** root `package.json`, `pnpm-lock.yaml`.
- **Steps:**
  1. Remove `minimatch@>=9 <10` and `brace-expansion@>=2 <3`. Add `"glob@>=9 <15": "^14.0.9"`, and for one
     re-lock only these exact pins, because newer `minimatch` releases exist:

     ```json
     "minimatch@>=9 <12": "11.0.25",
     "@isaacs/nonrecursive-glob-match": "1.1.13",
     ```

  2. Run `pnpm install --lockfile-only`. Then set `minimatch@>=9 <12` to `^11.0.25`, remove the helper's pin,
     and run it twice more. pnpm keeps a locked version that satisfies its range, so 11.0.25 stays and the
     last run changes nothing. Then run `pnpm install --frozen-lockfile`. Do not use `pnpm update` or
     delete the lockfile: either would take the newest release.
  3. No documents and no changeset (see the spec). Record a lesson only if the work teaches one that the
     spec does not already hold; otherwise report `nothing learned`.

- **Verify, on this final commit:**
  - AC1: `node $TOOLS/alerts-check.cjs .` prints `still matching 0`. On the base it prints 68.
  - AC2 and AC3: this lists `cross-spawn` 7.1.2, `vite` 8.1.7, and the three Vitest packages at 4.1.12,
    one line each.

    ```sh
    sed -n '/^packages:/,/^snapshots:/p' pnpm-lock.yaml |
      grep -E "^  '?(vite|vitest|cross-spawn|@vitest/(mocker|coverage-v8))@"
    ```

  - Pins held: `grep -E "^  '?(minimatch|glob|@isaacs/nonrecursive-glob-match)@" pnpm-lock.yaml` shows only
    `minimatch` 3.1.5 and 11.0.25, `glob` 14.0.9 and the helper 1.1.13, besides the override lines.
  - AC4: with no `.env` or `.env.local` in the apps, run `pnpm type-check`, `pnpm lint`, `pnpm test:local`
    and `pnpm build:local`, one at a time. `git diff --stat de50c6c -- '*.png'` prints nothing.
  - Forced majors: `node $TOOLS/parents-probe.cjs . apps/web/.next` prints the same result for each parent
    as on the base. Also run it on Node 22 (`~/.nvm/versions/node/v22.13.1/bin/node`).
  - Source maps: `find apps/*/.next/static -name '*.map'` prints nothing.
  - Browser files: build the base in a scratch folder, then run
    `python3 $TOOLS/browser-diff.py <base> <worktree>`. CSS must not differ. In the website only the
    release id may differ; in the admin, only minified local names at the same file size.
  - End-to-end: the design-system browser checks inside `build:local`. No new browser test, since no user
    flow changes; the QA below covers the live apps.

- **Commit:** `chore(ICR-273): force patched glob and minimatch majors`

**If checkpoint 3 fails a check,** drop its commit, repeat its AC checks on checkpoint 2, and post the
spec's four dismissal texts after the merge.

### The one-off scripts

- **`alerts-check.cjs <tree>`:** reads the open Dependabot alerts with `gh api --paginate`, and lists each
  one whose range matches a version under `packages:` in the lockfile.
- **`parents-probe.cjs <tree> <web .next>`:** works on a copy of the build in a temporary folder and sends
  nothing outside 127.0.0.1.
  1. For both Sentry copies, `@sentry/bundler-plugin-core` and `@sentry/bundler-plugins/core`: add a map
     beside each browser file, take the options from `@sentry/nextjs`'s own `getBuildPluginOptions`, and
     compare the files prepared for upload and the files removed by `deleteArtifacts()`.
  2. `rimraf` 5: delete by pattern through the async, sync and command-line forms.
  3. `@typescript-eslint/parser`: `projectService.allowDefaultProject` with matching and non-matching
     patterns, calling `clearCaches()` between cases.
- **`browser-diff.py <base> <new>`:** compares the contents of `.next/static` in both apps after masking
  debug ids, server action ids, chunk names and module ids.

## Before the merge: previews of the final commit

Both apps need a walk, because `package.json` changes in both.

- **Admin** (`idc-redentor-admin`), with the standing QA account: sign in through the login page, open
  several pages from the menu, reload one, sign out, and confirm that `/es-AR` redirects to the login page.
  This exercises `semver` in the server functions. No invites and no user changes. Signing out ends every
  session of that account, so do not run this while another run uses it.
- **Website** (`idc-redentor-web`): open the home page, a blog post and a sermon in both languages, in light
  and dark theme. Styles load and the console has no new error. Take one script URL from the page and
  request it with `.map` added: the answer is 404.
- **Build logs** of both previews: the install passes on Vercel's Node 22, and the website's Sentry step
  reports no error.

## If `main` moves before the merge

Bring in the new `main`, take its `pnpm-lock.yaml` whole, keep this ticket's `package.json` changes, and
re-lock with checkpoint 1's temporary Vite step and checkpoint 3's temporary pins. Do not merge the lockfile by hand. Then repeat checkpoint
3's checks, the reviews and the preview QA.

## After the merge

- The same walks on `https://staging.idcredentor.org` and `https://staging.ministerio.idcredentor.org`,
  once they serve the merged commit.
- **AC1:** once GitHub has rescanned `main`, this prints `68 fixed`:

  ```sh
  for n in 70 143 144 146 147 148 161 162 163 164 165 166 168 170 175 176 178 179 180 181 182 191 192 \
    193 194 195 196 197 198 199 200 201 220 221 222 226 227 231 232 233 234 235 236 238 239 243 244 245 \
    249 250 251 252 253 256 271 276 283 284 285 286 295 296 302 303 304 305 306 309; do
    gh api "repos/{owner}/{repo}/dependabot/alerts/$n" --jq .state
  done | sort | uniq -c
  ```

  If one stays open, find out why before dismissing it with a written reason.
