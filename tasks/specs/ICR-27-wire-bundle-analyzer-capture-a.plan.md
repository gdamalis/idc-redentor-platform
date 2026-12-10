# ICR-27 Implementation Plan

Spec: [`ICR-27-wire-bundle-analyzer-capture-a.md`](./ICR-27-wire-bundle-analyzer-capture-a.md)

> **Notes on repo conventions:**
>
> - `commitType` is `chore`: no changeset (`docs/architecture/versioning.md`).
> - `tasks/lessons.md` is gitignored; never stage it.
> - Sensitive paths touched: `apps/web/package.json`, `turbo.json`, `apps/web/config/plugins.js`
>   (delete). `apps/web/next.config.ts` and `pnpm-lock.yaml` must show **no diff** (product-judge ruling: reading B, built-in Turbopack
>   analyzer, no `@next/bundle-analyzer`).
> - Run every `apps/web` command from the worktree. Builds use the blank env files
>   (`cp apps/web/.env.example apps/web/.env.local` and the same for `apps/admin` if missing), so
>   before and after are built the same way.
> - Staging dir for machine-local artifacts: `/tmp/yoke-1000/` (never committed).

## Checkpoint 1 — Measurement script and the baseline numbers (AC2)

- **Files touched:** `apps/web/scripts/bundle-stats.mjs` (new), `apps/web/scripts/bundle-stats.test.mjs`
  (new, first line `// @vitest-environment node`), `apps/web/package.json` (add the
  `"bundle:stats": "node scripts/bundle-stats.mjs"` script only).
- **Work:**
  1. Write the test first, from a fixture of 3 routes sharing 2 chunks and an injected `sizeOf`:
     per-route `chunks`/`rawBytes`/`gzipBytes`, sorted routes, `uniqueFirstLoad` counts a shared
     chunk once, `compare` gives negative/positive/`null` deltas (route only on one side → `—` in
     markdown), `toMarkdown` prints KB with one decimal, the CLI path exits `1` with
     "run `next build` first" when `.next/diagnostics/route-bundle-stats.json` is missing.
  2. Implement the interfaces in the spec (`summarize`, `compare`, `toMarkdown`, CLI with
     `--dir`, `--json`, `--compare`; gzip = `zlib.gzipSync` default level; `gitSha` from
     `git rev-parse --short HEAD`, `null` on failure). The CLI block runs only when the file is
     the entry module, so the test can import the functions.
  3. **Baseline** (app code is still the base commit's):
     `pnpm --filter @idcr/web build` then
     `pnpm --filter @idcr/web bundle:stats --json /tmp/yoke-1000/ICR-27-bundle-before.json > /tmp/yoke-1000/ICR-27-bundle-before.md`.
- **Verification steps:**
  - `pnpm --filter @idcr/web test scripts/bundle-stats.test.mjs` (red before step 2, green after).
  - The before table lists every route in `route-bundle-stats.json` with non-zero sizes.
- **Commit:** `chore(ICR-27): add bundle-stats script to measure first-load JS per route`

## Checkpoint 2 — Wire the analyzer behind `ANALYZE=true`; delete the dead plugin file (AC1, AC2)

- **Files touched:** `apps/web/package.json`, `turbo.json`, `apps/web/config/plugins.js` (delete).
- **Work:**
  1. `apps/web/package.json` scripts:
     `"build": "next build $([ \"$ANALYZE\" = true ] && echo --experimental-analyze)"` and
     `"analyze": "next experimental-analyze"`.
  2. `turbo.json` → `tasks.build.env`: add `"ANALYZE"`.
  3. `git rm apps/web/config/plugins.js`; grep the repo to confirm nothing references it.
  4. **Baseline analyzer report:** `ANALYZE=true pnpm --filter @idcr/web build`; open the report
     (`pnpm --filter @idcr/web analyze` serves the UI on port 4000), take a screenshot of the
     `/[locale]` client treemap to `/tmp/yoke-1000/ICR-27-analyze-before.png`, and note the five
     largest client modules on that route in `/tmp/yoke-1000/ICR-27-bundle-before.md`.
- **Verification steps:**
  - Analyze build, repo root: `rm -rf apps/web/.next && ANALYZE=true pnpm build` exits 0, the
    Turbo log for `@idcr/web:build` shows `next build --experimental-analyze`, and
    `apps/web/.next/diagnostics/analyze/` exists with a `data/` folder. On the base commit the same
    command leaves no such folder.
  - Plain build, repo root: with `ANALYZE` unset (`env -u ANALYZE`),
    `rm -rf apps/web/.next && env -u ANALYZE pnpm build` exits 0, the Turbo log for
    `@idcr/web:build` shows `next build` with no `--experimental-analyze`, and
    `apps/web/.next/diagnostics/analyze/` does not exist (`test ! -e` passes). Turbo must not replay
    the analyze run's cache here: the log shows a cache miss for `@idcr/web:build` (ANALYZE is part
    of the task hash).
  - Plain build, filtered: `rm -rf apps/web/.next && env -u ANALYZE pnpm --filter @idcr/web build`
    exits 0 and leaves no `diagnostics/analyze/` folder.
  - `git diff --stat origin/main -- apps/web/next.config.ts pnpm-lock.yaml` is empty.
- **Commit:** `chore(ICR-27): wire turbopack bundle analyzer behind ANALYZE and drop dead plugins.js`

## Checkpoint 3 — The motion module and its guards (AC3, AC4)

- **Files touched:** `apps/web/src/components/ui/motion/MotionScope.tsx` (new),
  `apps/web/src/components/ui/motion/index.ts` (new),
  `apps/web/src/components/ui/motion/MotionScope.test.tsx` (new), `apps/web/eslint.config.mjs`.
- **Work:**
  1. Test first: an `m.div` with `initial={{ opacity: 0 }}` inside `MotionScope` renders its text;
     a `motion.div` (imported straight from `framer-motion` in the test) inside `MotionScope`
     throws (silence the expected console error in that case).
  2. `MotionScope.tsx` (`"use client"`): `export function MotionScope({ children }: MotionScopeProps)`
     returning `<LazyMotion features={domAnimation} strict>{children}</LazyMotion>`;
     `interface MotionScopeProps { children: React.ReactNode }`.
  3. `index.ts`: `export { MotionScope } from "./MotionScope"; export { m, AnimatePresence, useReducedMotion } from "framer-motion";`
  4. `eslint.config.mjs`: add a block for `**/*.{ts,tsx}` with `ignores: ["src/components/ui/motion/**", "**/*.test.{ts,tsx}"]`
     and `"no-restricted-imports": ["error", { paths: [{ name: "framer-motion", message: "Import m, AnimatePresence and useReducedMotion from @src/components/ui/motion and wrap the tree in <MotionScope> (see docs/architecture/bundle-size.md)." }], patterns: [{ group: ["framer-motion/*"], message: "Same rule as framer-motion." }] }]`.
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/components/ui/motion` green.
  - `pnpm --filter @idcr/web lint` now reports exactly the 8 component files (expected red until CP4).
- **Commit:** `refactor(ICR-27): add LazyMotion motion module and lint rule against direct framer imports`

## Checkpoint 4 — Convert the eight components (AC3, AC4)

- **Files touched:** `apps/web/src/components/ui/icon-card/IconCard.tsx`,
  `.../features/our-mission-section/OurMissionSection.tsx`, `.../features/our-mission-cta/OurMissionCta.tsx`,
  `.../features/blog-section/BlogPostCard.tsx`, `.../features/sermon-section/SermonCard.tsx`,
  `.../shared/header/Header.tsx`, `.../features/blog-post-details/LikeButton.tsx`,
  `.../features/sermon-details/SermonAudioPlayer.tsx`, `.../features/sermon-section/SermonCard.test.tsx`,
  `.../features/sermon-details/SermonAudioPlayer.test.tsx` (all under `apps/web/src/components/`).
- **Work:**
  1. In each component: import from `@src/components/ui/motion`; `motion.X` → `m.X`; wrap every
     returned tree (both `Header` variants) in `<MotionScope>`. Do not touch any prop, value,
     class, key or element type.
  2. In the two tests: `vi.mock("@src/components/ui/motion", …)` exposing `m` (same stripped
     elements as today), a pass-through `MotionScope`, `AnimatePresence`, `useReducedMotion`.
     Assertions unchanged.
- **Verification steps:**
  - `pnpm --filter @idcr/web lint` green (rule satisfied), `pnpm --filter @idcr/web type-check`
    green, `pnpm --filter @idcr/web test` green.
  - `grep -rn "from \"framer-motion\"" apps/web/src | grep -v "ui/motion/\|\.test\."` is empty.
  - `git diff` of each component shows only the import line, `motion.` → `m.` and the wrapper.
- **Commit:** `refactor(ICR-27): render framer motion components through LazyMotion with domAnimation`

## Checkpoint 5 — End-to-end non-regression spec (AC4)

- **Files touched:** `apps/web/e2e/public/motion-lazy-features.spec.ts` (new).
- **Work:** as specified in the spec table (both locales; routes `/`, `/community`, `/come-meet-us`,
  `/blog`, `/predicas`, first blog post, first sermon; no page or console errors; after scrolling
  to the bottom and waiting for reveals no element keeps an inline `opacity: 0`; lazy map iframe on
  come-meet-us when the banner exists; sermon detail under `reducedMotion: "reduce"`). Discover
  slugs from the index pages like `e2e/public/sermon-audio-language-interpreter.spec.ts`; skip,
  never fail, when content is absent. Never click Like.
- **Verification steps:**
  - `pnpm --filter @idcr/web exec playwright test --project=e2ePublic e2e/public/motion-lazy-features.spec.ts --list` lists the tests.
  - Run it against the PR preview in QA (`BASE_URL=<preview>`); locally against `pnpm start` only
    if a local DB is configured (content routes need `MONGODB_URI`).
- **Commit:** `test(ICR-27): add e2e guard that motion reveals and the map still render in both locales`

## Checkpoint 6 — After numbers and documents (AC2, AC3)

- **Files touched:** `docs/architecture/bundle-size.md` (new), `CLAUDE.md`,
  `docs/architecture/code-patterns-and-conventions.md`.
- **Work:**
  1. `rm -rf apps/web/.next && pnpm --filter @idcr/web build`, then
     `pnpm --filter @idcr/web bundle:stats --json /tmp/yoke-1000/ICR-27-bundle-after.json --compare /tmp/yoke-1000/ICR-27-bundle-before.json > /tmp/yoke-1000/ICR-27-bundle-compare.md`.
  2. Check the pass rule: every route that renders a converted component has a negative gzip delta;
     no route has a positive one. If a route grows, stop and find out why before going on.
  3. `ANALYZE=true pnpm --filter @idcr/web build`; screenshot the `/[locale]` client treemap to
     `/tmp/yoke-1000/ICR-27-analyze-after.png`.
     3a. Barrel / `import *` check (spec A9): in the analyzer UI, for `/[locale]` and `/predicas`,
     look for client modules the route never renders that arrive through a re-export
     (`index.ts`, `@idcr/ui`, `lucide-react`, `@heroicons/react`) or a namespace import. Record
     the result in `bundle-size.md` in one or two sentences; any real bloat goes under follow-ups,
     not fixed in this ticket.
  4. Write `docs/architecture/bundle-size.md` (contents listed under the spec's
     `## Documents to update`, with the compare table and both SHAs, the barrel check result, and
     the required "Experimental flag" paragraph: `--experimental-analyze` / `experimental-analyze`
     are experimental in Next 16.2.11 and renamed `next build --analyze` / `next analyze` in later
     releases, so the two scripts must change on a Next upgrade); update `CLAUDE.md` and
     `code-patterns-and-conventions.md` §3.5 as listed there.
  5. Hand the compare table and both screenshots to the PR author for the PR body and the ticket
     comment (owner direction: numbers on the PR and the ticket).
- **Verification steps:** `pnpm format:check` passes on the changed docs; the doc's table equals
  `/tmp/yoke-1000/ICR-27-bundle-compare.md`; `grep -n "next build --analyze" docs/architecture/bundle-size.md`
  and `grep -n "experimental" docs/architecture/bundle-size.md` both match; the doc has a barrel
  check sentence.
- **Commit:** `docs(ICR-27): record bundle baseline, after numbers and the motion import rule`

## Checkpoint 7 — Full local verification (AC5) — first gate

- **Files touched:** none.
- **Verification steps:** `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local`,
  and `ANALYZE=true pnpm build` once more, all exit 0. Local visual pass with `pnpm build && pnpm start`
  (fill `.env.local` only if a non-production DB is available) of home, community, come-meet-us,
  blog, blog detail, sermons and sermon detail in `es-AR` and `en-US`; otherwise the visual check
  runs on the PR preview in QA, with before (staging) and after (preview) screenshots per page and
  locale.
- **Commit:** none (fixes found here go in a `fix(ICR-27): …` commit).
