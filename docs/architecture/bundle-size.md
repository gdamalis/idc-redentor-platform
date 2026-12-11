# Bundle size: analyzing and measuring `apps/web`

How to look at what `apps/web` ships to the browser, the baseline recorded in ICR-27, and the rule that
keeps Framer Motion small. Everything here is `apps/web` only (`apps/admin` has no analyzer).

## Commands

| Command                                                                          | What it does                                                                                                          |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `ANALYZE=true pnpm build`                                                        | Normal production build (through Turbo), plus the Turbopack analyzer report in `apps/web/.next/diagnostics/analyze/`  |
| `ANALYZE=true pnpm --filter @idcr/web build`                                     | Same, without Turbo                                                                                                   |
| `pnpm --filter @idcr/web analyze`                                                | Analysis only (no build), then serves the interactive UI on `http://127.0.0.1:4000`                                   |
| `pnpm --filter @idcr/web bundle:stats [--json out.json] [--compare before.json]` | Prints first-load JS per route (raw and gzip) from the last build; `--compare` diffs against an earlier `--json` file |

Without `ANALYZE=true` the build command is exactly `next build`. Vercel runs `next build` from
`apps/web/vercel.json` and never sets `ANALYZE`, so production builds are unchanged. `ANALYZE` is listed in
`turbo.json` `tasks.build.env`, so Turbo passes it to the task and an analyze build never replays a plain
build's cache.

### Why the built-in analyzer, not `@next/bundle-analyzer`

`next build` uses Turbopack in Next 16. `@next/bundle-analyzer` only adds a webpack hook, which a Turbopack
build never runs, so it would report a bundle production never ships. The Turbopack Next.js Bundle Analyzer
measures the real build and needs no dependency and no `next.config.ts` change (product-judge ruling,
2026-12-10).

### Experimental flag

`next build --experimental-analyze` and `next experimental-analyze` are **experimental** flags of Next
16.2.11. Later Next releases rename them `next build --analyze` and `next analyze`. On a Next upgrade, switch
the `build` and `analyze` scripts in `apps/web/package.json` to the new names: an unknown flag makes
`ANALYZE=true pnpm build` fail (a plain build is unaffected, it passes no flag).

## Measurement method

`bundle:stats` reads `.next/diagnostics/route-bundle-stats.json` (written by every `next build` in 16.2: per
route, the first-load client chunks) and sums the size of those chunk files: raw bytes, and gzip bytes
(Node `zlib.gzipSync`, default level, per chunk file). Vercel serves brotli, so absolute numbers differ from
what a browser downloads; the before/after delta is what matters. Both builds ran locally on the same
machine with the blank env files (`cp apps/web/.env.example apps/web/.env.local`, see
[`local-checks.md`](local-checks.md)). Gzip differences of a few bytes with identical raw bytes are
build noise (a changed hash string inside a chunk), not a regression.

## Baseline (before) and after: ICR-27

Before: commit `c4d6246` (the base commit's app code plus the ICR-27 spec; no app change). After:
commit `6ae3500` (all eight Framer Motion components on `LazyMotion`). First-load JS per route:

| Route                     | Raw before | Raw after | Gzip before | Gzip after | Gzip delta |
| ------------------------- | ---------: | --------: | ----------: | ---------: | ---------: |
| /\_not-found              |   838.0 KB |  838.0 KB |    251.8 KB |   251.8 KB |    +0.0 KB |
| /[locale]                 |  1576.6 KB | 1535.7 KB |    460.6 KB |   448.8 KB |   -11.8 KB |
| /[locale]/[topic]         |  1161.7 KB | 1120.7 KB |    362.8 KB |   350.9 KB |   -11.9 KB |
| /[locale]/blog            |  1160.2 KB | 1119.0 KB |    361.9 KB |   349.9 KB |   -11.9 KB |
| /[locale]/blog/[slug]     |  1196.1 KB | 1155.1 KB |    375.2 KB |   363.4 KB |   -11.8 KB |
| /[locale]/come-meet-us    |  1606.0 KB | 1565.0 KB |    470.6 KB |   458.8 KB |   -11.9 KB |
| /[locale]/community       |  1577.9 KB | 1537.1 KB |    461.0 KB |   449.2 KB |   -11.8 KB |
| /[locale]/predicas        |  1160.3 KB | 1119.2 KB |    361.9 KB |   350.0 KB |   -11.9 KB |
| /[locale]/predicas/[slug] |  1198.1 KB | 1157.2 KB |    375.5 KB |   363.7 KB |   -11.8 KB |
| /[locale]/who-is-jesus    |  1044.7 KB | 1044.7 KB |    323.6 KB |   323.6 KB |    +0.0 KB |

All unique first-load chunks: 29 chunks, 1754.0 KB raw / 524.8 KB gzip before;
29 chunks, 1715.3 KB raw / 513.7 KB gzip after.

Every route that renders a Framer Motion component, including the shared layout routes, drops about 11.9 KB
gzip (about 41 KB raw). `/_not-found` and `/[locale]/who-is-jesus` ship no Framer Motion and are unchanged in
raw bytes (the +3 bytes of gzip is the build noise described above).

### Largest client modules on `/[locale]` (analyzer, before, uncompressed)

1. `zod` v4: 393 KB (of which `locales/` 218 KB and `core/` 135 KB)
2. `next` `dist/`: 359 KB (client 133 KB, compiled 87 KB, `react-dom` client 61 KB)
3. `framer-motion` + `motion-dom`: about 104 KB (67 KB + 38 KB)
4. `@headlessui/react`: 57 KB
5. `@sentry/core`: 44 KB

After the change the `/[locale]` client view is 3.13 MB uncompressed over 958 modules (3.21 MB over 991
modules before).

## The motion rule

Import Framer Motion **only** through `@src/components/ui/motion`, and use `m`, never `motion`:

```tsx
import {
  MotionScope,
  m,
  AnimatePresence,
  entranceProps,
  useReducedMotion,
} from "@src/components/ui/motion";

const reduce = useReducedMotion();
return (
  <MotionScope>
    <m.div {...entranceProps(reduce)} />
  </MotionScope>
);
```

`MotionScope` is `<MotionConfig reducedMotion="user"><LazyMotion features={domAnimation} strict>`. Entrances
use `entranceProps` / `entranceVariants` instead of hand-written `initial` / `whileInView`, so they render
their final state at once for visitors who ask to reduce motion (`docs/architecture/design-system.md` §4b). `domAnimation` covers `initial`, `animate`,
`exit`, `whileInView`, `whileTap` and `AnimatePresence`; it leaves out the `layout` and `drag` features that
`motion` always bundles. Enforcement:

- ESLint `no-restricted-imports` bans `framer-motion` and `framer-motion/*` everywhere except
  `src/components/ui/motion/**` and test files.
- `strict` makes a leftover `motion.*` inside a `MotionScope` throw at render (covered by
  `MotionScope.test.tsx`).
- If you need `layout`, `layoutId` or `drag`, use `domMax` in a separate scope and say why in the PR.

The scope is per component, not in the root layout: a layout-level provider would add `domAnimation` to
`who-is-jesus` and `_not-found`, which ship no Framer Motion today. `domAnimation` loads synchronously so
entrance animations start on hydration as before. The e2e guard is `e2e/public/motion-lazy-features.spec.ts`.

## The map was not code-split

The only map is the `<iframe loading="lazy">` in `CommunityEvent`, a server component. It ships no client
JavaScript, so `next/dynamic` would add a client boundary and bytes instead of removing them. The footer has
no map.

## Barrel and `import *` check (ICR-27)

The analyzer module data of the production build holds individual icon modules only (23 `lucide-react` icon files
and 13 `@heroicons/react` icon files), not whole icon libraries, and the namespace imports in `src` are of
`@sentry/nextjs`, `react` and `@radix-ui/react-toast` (tree-shaken ESM), so no barrel or `import *` bloat was
found. One real finding for the follow-ups: `zod` v4's `locales/` folder (218 KB uncompressed) reaches the
client bundle.

## Follow-ups (not done in ICR-27)

- Load the Framer Motion features asynchronously (`features={() => import(...)}`) for a further saving, after
  checking it does not delay entrance animations.
- Gate bundle size in CI (needs a stable threshold from several measured builds).
- The large root chunks (React, Sentry client) were only named, not reduced.
- Find why all of `zod` v4's locales reach the client bundle and import a smaller entry point.
