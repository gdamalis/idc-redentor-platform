# ICR-27: Wire the bundle analyzer, capture a baseline, and reduce the largest chunks

Plan: [`ICR-27-wire-bundle-analyzer-capture-a.plan.md`](./ICR-27-wire-bundle-analyzer-capture-a.plan.md)

Every unqualified app path below is under `apps/web/` (owner direction, 2026-12-10). Base commit
for every "before" number: `85053e9` (the worktree's merge base with `main`).

## Facts this spec rests on (checked 2026-12-10)

- `apps/web` runs Next `16.2.11`. `next build` uses **Turbopack** by default; nothing in the repo
  passes `--webpack`. Vercel builds the site with `apps/web/vercel.json` → `buildCommand: "next build"`,
  not with the `package.json` `build` script.
- The current official Next.js 16 guide ("Optimizing package bundling",
  `nextjs.org/docs/app/guides/package-bundling`) names two tools: the **Next.js Bundle Analyzer for
  Turbopack** (available since 16.1) and **`@next/bundle-analyzer` for webpack**. The webpack plugin
  only adds a `webpack()` hook, which a Turbopack build never runs.
- The installed CLI (16.2.11) has the Turbopack analyzer as `next build --experimental-analyze`
  (a real build that also writes the analyzer UI and data to `.next/diagnostics/analyze/`) and
  `next experimental-analyze [--output]` (analysis only, no build). Later Next releases rename it
  `next analyze` / `next build --analyze`.
- Every `next build` in 16.2 writes `.next/diagnostics/route-bundle-stats.json`: for each route, its
  first-load client chunk paths and their uncompressed total. The build no longer prints
  "First Load JS", so this file is the measurement source.
- A stale build of `main` (2026-11-20) shows the shape of the problem: `/[locale]` loads 19 chunks,
  ~1.27 MB raw / ~388 KB gzip; one ~111 KB raw chunk holds Framer Motion and is shipped on every
  route that renders a motion component (home, community, come-meet-us, blog, blog detail, sermons,
  sermon detail) but not on `who-is-jesus`, `[topic]` or `_not-found`.
- Framer Motion `12.23.24`. Eight client components import `motion` from `framer-motion`:
  `IconCard`, `OurMissionSection`, `OurMissionCta`, `BlogPostCard`, `SermonCard`, `Header`,
  `LikeButton` (+ `AnimatePresence`) and `SermonAudioPlayer` (+ `AnimatePresence`,
  `useReducedMotion`). They use only `initial`/`animate`/`exit`/`whileInView`/`whileTap` and
  `AnimatePresence`, all covered by the `domAnimation` feature set; none uses `layout`, `layoutId` or
  `drag` (the `domMax` features that `motion` always ships).
- The only map is the `<iframe loading="lazy">` in `src/components/features/community-event/CommunityEvent.tsx`,
  a **server** component (uses `getTranslations` from `next-intl/server`, no `"use client"`). It ships
  no client JavaScript. `src/components/shared/footer/Footer.tsx` has no map or iframe.
- `config/plugins.js` requires `@next/bundle-analyzer` and `next-pwa` (neither installed) and is
  imported by nothing.

## 1. Reading of the acceptance criteria

1. **AC1 — `ANALYZE=true pnpm build` produces a bundle report without breaking the
   `withNextIntl` / headers / images config.**
   _Ruled by the product judge on 2026-12-10: reading B (see `## Assumptions`, A1). No
   `@next/bundle-analyzer`._ The analyzer is the Turbopack-native Next.js Bundle Analyzer, switched on by
   the same `ANALYZE=true` flag the ticket names. `apps/web/package.json` `build` becomes
   `next build $([ "$ANALYZE" = true ] && echo --experimental-analyze)`, so:
   - `ANALYZE=true pnpm build` (repo root, through Turbo) and `ANALYZE=true pnpm --filter @idcr/web build`
     run a normal production build **and** write the analyzer report to
     `apps/web/.next/diagnostics/analyze/` (interactive UI files + `data/`).
   - Without `ANALYZE=true` the command is exactly `next build`, as today.
   - `turbo.json` → `tasks.build.env` gains `"ANALYZE"`, so Turbo's strict env mode passes the flag
     to the task and keys its cache on it (an analyze build never replays a plain build's cache).
   - `next.config.ts` is **not changed**: no new wrapper, so `withSentryConfig(withNextIntl(nextConfig))`,
     `images`, `headers`, `transpilePackages`, `optimizePackageImports` and `outputFileTracingRoot` stay
     byte-identical. No new dependency.
   - `apps/web/package.json` gains `"analyze": "next experimental-analyze"` (opens the interactive UI
     on port 4000 for a person) and `"bundle:stats": "node scripts/bundle-stats.mjs"` (AC2/AC3 numbers).
   - `config/plugins.js` is deleted (owner direction).
   - Vercel is untouched: it runs `next build` from `vercel.json`, and `ANALYZE` is not set there.

2. **AC2 — A baseline (before) report is captured and recorded on the ticket and PR.**
   The baseline is measured on the base commit's code, before any app change, by a new script
   `scripts/bundle-stats.mjs` that reads `.next/diagnostics/route-bundle-stats.json` and the chunk
   files it lists. Per route it reports: chunk count, raw bytes, gzip bytes (Node `zlib.gzipSync`,
   default level 6, summed per chunk file). It also reports the total of all unique first-load chunks.
   The baseline is: (a) the script's JSON saved to `/tmp/yoke-1000/ICR-27-bundle-before.json` and its
   markdown table, and (b) the analyzer report from `ANALYZE=true pnpm --filter @idcr/web build`
   (a screenshot of the `/[locale]` client treemap, and the five largest client modules on that route
   read from the UI). Both builds run locally with the blank env files `docs/architecture/local-checks.md`
   describes, so before and after are built the same way. The table and screenshot go into the PR
   body and a ticket comment, and the table is committed in `docs/architecture/bundle-size.md`.

3. **AC3 — At least one heavy client surface is code-split via `next/dynamic` or `LazyMotion`, with a
   measurable reduction in the after report.**
   All eight Framer Motion components switch from `motion.*` to `m.*` inside a
   `<LazyMotion features={domAnimation} strict>` scope, through one local module
   `src/components/ui/motion/` that is the only place allowed to import `framer-motion`. This drops the
   `layout` + `drag` feature code that `motion` always bundles. The map is left as is (A3).
   **Measured pass:** in the `bundle:stats --compare` output against the baseline JSON, the gzip
   first-load bytes of `/[locale]` and of every other route that renders a converted component are
   lower than before, and no route is higher. The compare table is the "after report".

4. **AC4 — No visual or behavioural regression on the affected pages in es-AR and en-US; animations
   and the map still render.**
   Same DOM, same animation values (`initial`, `animate`, `whileInView`, `viewport`, `transition`,
   `exit`, `whileTap`), same reduced-motion handling (`SermonAudioPlayer` keeps
   `useReducedMotion`; the others keep animating as today; no `MotionConfig` is added). `LazyMotion`
   renders no DOM element. `domAnimation` is loaded synchronously, so entrance animations start on
   hydration exactly as today (A2). The map iframe is unchanged. Proven by: the existing component
   tests, a new e2e spec (below) run against the PR preview in both locales, and QA screenshots of
   home, community, come-meet-us, blog, blog detail, sermons and sermon detail in both locales.

5. **AC5 — `pnpm type-check`, `pnpm lint` and `pnpm build` stay green.**
   Run as the project's local checks: `pnpm type-check`, `pnpm lint`, `pnpm test:local`,
   `pnpm build:local`, plus `ANALYZE=true pnpm build` once.

### Out of scope (from the ticket)

Replacing Framer Motion or the map; image and font loading; CI gating on bundle size; the large
root chunks (React, Sentry client) beyond naming them in the baseline doc; adding the analyzer to
`apps/admin`.

## 2. Files to add or change, and tests

| File                                                                                                                                                        | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | How it fails on the old code                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `apps/web/scripts/bundle-stats.mjs` (new)                                                                                                                   | Measurement CLI + exported pure functions (interfaces below).                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | n/a (tool)                                                                                                          |
| `apps/web/scripts/bundle-stats.test.mjs` (new, `// @vitest-environment node`)                                                                               | Fixture `route-bundle-stats.json` + injected size reader: per-route raw/gzip sums, unique-chunk total, route sort order, compare deltas (incl. a route present on one side only, rendered `—`), markdown output, clear error when the stats file is missing.                                                                                                                                                                                                                                                                              | Module does not exist: import fails.                                                                                |
| `apps/web/package.json`                                                                                                                                     | `build` script gains the `ANALYZE` switch; add `analyze` and `bundle:stats` scripts. No dependency change.                                                                                                                                                                                                                                                                                                                                                                                                                                | Old `ANALYZE=true pnpm build` writes no `.next/diagnostics/analyze/` (checked by hand, plan CP2).                   |
| `turbo.json`                                                                                                                                                | Add `"ANALYZE"` to `tasks.build.env`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Old root `ANALYZE=true pnpm build` strips the flag from the task.                                                   |
| `apps/web/config/plugins.js`                                                                                                                                | Delete.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | —                                                                                                                   |
| `apps/web/src/components/ui/motion/MotionScope.tsx` (new, `"use client"`)                                                                                   | `MotionScope({ children })` → `<LazyMotion features={domAnimation} strict>{children}</LazyMotion>`.                                                                                                                                                                                                                                                                                                                                                                                                                                       | —                                                                                                                   |
| `apps/web/src/components/ui/motion/index.ts` (new)                                                                                                          | Re-exports `MotionScope`, `m`, `AnimatePresence`, `useReducedMotion`. The one allowed `framer-motion` import site.                                                                                                                                                                                                                                                                                                                                                                                                                        | —                                                                                                                   |
| `apps/web/src/components/ui/motion/MotionScope.test.tsx` (new)                                                                                              | (a) an `m.div` inside `MotionScope` renders its child and initial style; (b) a `motion.div` inside `MotionScope` throws (strict mode), proving any missed conversion fails loudly.                                                                                                                                                                                                                                                                                                                                                        | Module does not exist: import fails.                                                                                |
| `apps/web/eslint.config.mjs`                                                                                                                                | `no-restricted-imports` error for `framer-motion` and `framer-motion/*` in `**/*.{ts,tsx}`, except `src/components/ui/motion/**` and `**/*.test.{ts,tsx}`; message points to `@src/components/ui/motion` and `docs/architecture/bundle-size.md`.                                                                                                                                                                                                                                                                                          | `pnpm lint` on old code reports 8 errors (the eight components).                                                    |
| `IconCard.tsx`, `OurMissionSection.tsx`, `OurMissionCta.tsx`, `BlogPostCard.tsx`, `SermonCard.tsx`, `Header.tsx`, `LikeButton.tsx`, `SermonAudioPlayer.tsx` | Import from `@src/components/ui/motion`; `motion.X` → `m.X`; wrap the component's returned tree (each branch, for `Header`'s two variants) in `<MotionScope>`. No prop or class change.                                                                                                                                                                                                                                                                                                                                                   | Fail the new lint rule before conversion.                                                                           |
| `src/components/features/sermon-section/SermonCard.test.tsx`, `src/components/features/sermon-details/SermonAudioPlayer.test.tsx`                           | Mock `@src/components/ui/motion` instead of `framer-motion` (`m` in place of `motion`, plus a pass-through `MotionScope`); assertions unchanged, including the reduced-motion ones.                                                                                                                                                                                                                                                                                                                                                       | With the old mock target the converted components load real Framer Motion and the mocked `motion` is unused.        |
| `apps/web/e2e/public/motion-lazy-features.spec.ts` (new, project `e2ePublic`)                                                                               | Per locale (`es-AR`, `en-US`): visit `/`, `/community`, `/come-meet-us`, `/blog`, `/predicas`, first blog post and first sermon (skip when none); no `pageerror` and no console error; scroll to the bottom, wait for reveals, then no element still carries an inline `opacity: 0`; on come-meet-us an `iframe[loading="lazy"]` is present when the event banner exists (skip otherwise); sermon detail with `reducedMotion: "reduce"` renders the player button with no page error. Never clicks Like (no database writes on previews). | Non-regression guard for AC4: passes on old code by design, fails if strict mode throws or a reveal never finishes. |
| `docs/architecture/bundle-size.md` (new)                                                                                                                    | How to analyze and measure; baseline + after tables; motion import rule; why the map was not split.                                                                                                                                                                                                                                                                                                                                                                                                                                       | —                                                                                                                   |
| `CLAUDE.md`, `docs/architecture/code-patterns-and-conventions.md`                                                                                           | See `## Documents to update`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | —                                                                                                                   |

### Script interfaces (`apps/web/scripts/bundle-stats.mjs`)

```ts
// JSDoc-typed in the .mjs file; shapes shown as TypeScript for precision.
interface RouteBundleStat {
  // one entry of .next/diagnostics/route-bundle-stats.json
  route: string;
  firstLoadUncompressedJsBytes: number;
  firstLoadChunkPaths: string[]; // relative to apps/web, e.g. ".next/static/chunks/x.js"
}
interface RouteSummary {
  route: string;
  chunks: number;
  rawBytes: number;
  gzipBytes: number;
}
interface BundleSummary {
  measuredAt: string; // ISO timestamp
  gitSha: string | null; // `git rev-parse --short HEAD`, null when unavailable
  routes: RouteSummary[]; // sorted by route
  uniqueFirstLoad: { chunks: number; rawBytes: number; gzipBytes: number };
}
interface CompareRow {
  route: string;
  before: RouteSummary | null;
  after: RouteSummary | null;
  gzipDelta: number | null; // after - before; null when one side is missing
}

export function summarize(
  stats: RouteBundleStat[],
  sizeOf: (path: string) => { raw: number; gzip: number },
): Omit<BundleSummary, "measuredAt" | "gitSha">;
export function compare(
  before: BundleSummary,
  after: BundleSummary,
): CompareRow[];
export function toMarkdown(summary: BundleSummary, rows?: CompareRow[]): string; // KB with 1 decimal
```

CLI: `node scripts/bundle-stats.mjs [--dir .next] [--json <out.json>] [--compare <before.json>]`.
Prints the markdown table to stdout; exits `1` with "run `next build` first" when the stats file is
missing. Run from `apps/web` (the `bundle:stats` script does).

## Assumptions

- **A1 — Analyzer choice: ruled reading B** (product judge, 2026-12-10, recorded in the run's
  rulings). Next's built-in Turbopack analyzer; no `@next/bundle-analyzer`; `next.config.ts`
  unchanged. The two readings considered, kept for the record:
  Reading A (literal "Suggested approach"): add `@next/bundle-analyzer` as a dev dependency and wrap
  `next.config.ts` with it behind `ANALYZE=true`; because the plugin only hooks webpack, the analyze
  build must also run `next build --webpack`, so the report describes a webpack bundle that production
  never ships (production is Turbopack), and its numbers cannot be compared with the
  `route-bundle-stats.json` of a real build. Reading B (this spec): the Turbopack-native Next.js Bundle
  Analyzer behind the same `ANALYZE=true pnpm build` command, no new dependency, `next.config.ts`
  untouched. Recommended: **B**. It meets AC1's observable outcome with the builder production uses;
  the ticket predates Turbopack becoming the default; the current official Next.js 16 guide puts the
  webpack plugin under "for Webpack"; and B is cheaper to reverse (two script lines and one env name,
  versus a dependency, a config wrapper and a second builder). Sources: the ticket's AC1 and Scope,
  `apps/web/package.json`, `apps/web/vercel.json`, the installed `next build --help`, and the
  official guide. The ruling adds one duty: the doc must say the flag is experimental and renamed in
  later Next releases (see `## Documents to update`).
- **A2 — `domAnimation` loads synchronously**, not through the async `features={() => import(...)}`
  form. Async loading saves more bytes but delays every entrance animation (and the gradient
  `Header` title, often the largest paint) until an extra chunk arrives, which risks AC4. The ticket
  asks for "low-risk reductions". Source: the ticket's Suggested approach step 3 and AC4. The async
  form is listed as a follow-up in `docs/architecture/bundle-size.md`.
- **A3 — The map is not code-split.** `CommunityEvent` is a server component whose iframe already
  has `loading="lazy"`; it ships zero client JavaScript, so `next/dynamic` would add a client
  boundary and bytes instead of removing them, and `Footer` has no map. AC3 is "map/iframe **and/or**
  a Framer Motion component", so Framer Motion alone meets it. Source: the ticket's AC3 and the code
  cited above; the baseline doc records this as a measured skip.
- **A4 — `LazyMotion` scope is per component (`MotionScope`), not in the root layout.** A layout-level
  provider would put `domAnimation` into `who-is-jesus`, `[topic]` and `_not-found`, which ship no
  Framer Motion today, and grow them. Source: the baseline route table.
- **A5 — Reduced-motion behaviour is kept exactly as today**: only `SermonAudioPlayer` reads the OS
  preference; no global `MotionConfig reducedMotion="user"` is added (that would change behaviour and
  is not asked for). Source: AC4 ("no behavioural regression").
- **A6 — Measurement method.** First-load JS per route from `.next/diagnostics/route-bundle-stats.json`,
  gzip via Node `zlib` default level, both builds local with blank env files on the same machine.
  Vercel serves brotli, so absolute numbers differ from what a browser downloads; the before/after
  delta is what the ticket asks for. Source: the installed Next build code
  (`next/dist/build/route-bundle-stats.js`) and `docs/architecture/local-checks.md`.
- **A7 — Where numbers are recorded:** PR body and a ticket comment (owner direction), and the
  committed `docs/architecture/bundle-size.md` so later work can diff against it. The baseline JSON
  itself is not committed (machine-local build artifact); the doc names the measured commit.
- **A8 — No changeset.** `chore` cuts no release (`docs/architecture/versioning.md`).
- **A9 — Barrel / `import *` check (ticket's Suggested approach, step 3) is a check, not a fix.**
  A quick look (2026-12-10) finds only namespace imports of `@sentry/nextjs`, `react` and
  `@radix-ui/react-toast` (ESM namespaces, tree-shaken) and many local one-component `index.ts`
  re-exports; `@idcr/ui` is already in `optimizePackageImports`. The implementer re-checks it in the
  analyzer (plan CP6) and records the result in `bundle-size.md`. Any real bloat found is listed
  there as a follow-up, not fixed here: AC3 asks for one code-split surface, and Framer Motion
  meets it. Source: the ticket's Suggested approach step 3 and AC3; `apps/web/next.config.ts`.
- **A10 — Risk tier stays `standard`.** The change touches sensitive paths (`apps/web/package.json`,
  `turbo.json`, `apps/web/config/**`); nothing here lowers the tier.

## Documents to update

- `docs/architecture/bundle-size.md` (new): commands (`ANALYZE=true pnpm build`, `pnpm --filter
@idcr/web analyze`, `pnpm --filter @idcr/web bundle:stats [--compare]`), where output lands,
  measurement method (A6), baseline and after tables with commit SHAs, the five largest client
  modules on `/[locale]`, the motion rule (import only from `@src/components/ui/motion`, use `m`,
  enforced by lint), the map skip (A3), the barrel / `import *` check result (A9), follow-ups
  (async features, size gating in CI, root chunks, any barrel finding).
  **Required note (product-judge ruling):** a short "Experimental flag" paragraph stating that
  `next build --experimental-analyze` and `next experimental-analyze` are experimental flags of
  Next 16.2.11, that later Next releases rename them `next build --analyze` and `next analyze`,
  and that on a Next upgrade the `build` and `analyze` scripts in `apps/web/package.json` must be
  switched to the new names (an unknown flag makes `ANALYZE=true pnpm build` fail; a plain build is
  unaffected because it passes no flag).
- `CLAUDE.md`: Commands table gains `ANALYZE=true pnpm build` and `pnpm --filter @idcr/web bundle:stats`;
  the Stack line's "Framer Motion" notes "via `@src/components/ui/motion` (LazyMotion)".
- `docs/architecture/code-patterns-and-conventions.md` §3.5 Animation: a dated status note that
  Framer Motion is imported only through `@src/components/ui/motion` with `m` + `LazyMotion`
  (`domAnimation`), linking `bundle-size.md`. The stagger-drift notes stay as they are.

## Production steps

### At release time

None.

### Not at release time

None.
