# ICR-38 Implementation Plan

Spec: [`ICR-38-dx-encode-remaining-convention-baseline.md`](./ICR-38-dx-encode-remaining-convention-baseline.md)

> **Notes on repo conventions:**
>
> - Strictly docs-only pass: zero edits under `apps/` or `packages/`.
> - No `.changeset/*.md` file (`chore` + zero workspace packages changed, per `docs/architecture/versioning.md`).
> - `tasks/lessons.md` is gitignored (`.gitignore:55`): update `<mainRepoRoot>/tasks/lessons.md` in place and **never** `git add -f` it; verify `git status --porcelain` in both the worktree and `<mainRepoRoot>` stays clean of untracked/ignored lessons edits.
> - Leave `<mainRepoRoot>/.yoke/runs/_project/owner-brief-pending.md` untouched (emptied only after merge per `yoke/skills/orchestrate/SKILL.md` § 4).
> - Prettier Markdown hygiene (`ICR-134` lesson): backtick all globs, file paths, and identifiers with underscores (`@lib/content/*`, `apps/web/src/app/api/*`, `visitor_id`, etc.) and verify with `pnpm format:check` after every edit.

## Checkpoint 1 — Encode remaining §10 conventions in `CLAUDE.md` (AC1)

- **Files touched:**
  - `CLAUDE.md`
- **Work:**
  1. In `CLAUDE.md` `### Content & data paths` (line 107):
     - Tighten the ASCII diagram `Reads:` line from `→ RSC pages/components` to `→ RSC pages/layout` so it aligns with the fetch-in-page rule.
  2. In `CLAUDE.md` `## Code Conventions`:
     - Update the **Functional-first — avoid classes** bullet to cite `apps/web/src/service/like.service.ts` (`LikesOutcome`) explicitly as the discriminated-union failure-return example (`{ ok: true; ... } | { ok: false; reason: ... }`) and note the factory + adapter + `interface` + env-switch pattern for pluggable integrations (per `apps/web/src/service/mailing.service.ts`).
     - Tighten the **RSC-first** bullet (`CLAUDE.md:149`) to explicitly encode §10 #2: RSC-by-default — add `'use client'` only when a component needs a React hook or browser API (i18n alone on the server is not a reason), pushing the client boundary to the leaf (keeping error boundaries and Suspense for async work).
     - Extend the **Naming** bullet (`CLAUDE.md:152`) to explicitly encode §10 #9's naming suffix and prop conventions: `get*` (`get*.ts`) for content getters in `apps/web/lib/content/`, `*.service.ts`, `*.adapter.ts`, `*.template.ts`, `*Variants` for CVA helpers, `on*` callback props, and `Readonly<>` page/metadata props (alongside the existing auxiliary-verb booleans, `handle*` event handlers, lowercase-dash directories, and named exports for components).
     - Add explicit bullets for the four remaining unwritten §10 conventions:
       - **Fetch-in-page, render-in-component:** RSC pages (and the locale layout for shared chrome) fetch via `@lib/content/*` getters and pass typed props (`content`, `posts`, `sermons`) down; presentational components never fetch CMS content.
       - **Locale layout owns `<html>`/`<body>`, providers, and chrome:** `apps/web/src/app/[locale]/layout.tsx` renders `<html>`/`<body>`, fonts, providers (`ThemeProvider`, `NextIntlClientProvider`), GTM/consent/analytics, and site chrome (nav, footer, subscribe banner) fetched once; `apps/web/src/app/layout.tsx` stays bare (no `<html>`/`<body>`, mounting only `ThemeHeadBridge` + `{children}`).
       - **SSR-safe browser-only reads via `useSyncExternalStore`:** use `useSyncExternalStore` with an explicit server snapshot (e.g. `apps/web/src/hooks/use-consent-preference.ts`, `apps/web/src/components/features/blog-post-details/ShareButton.tsx`) whenever client code reads browser-only APIs (`localStorage`, `navigator.share`), avoiding hydration mismatches.
       - **SEO metadata via builders:** build page, article, and sermon metadata and JSON-LD through `@lib/metadata` (`buildPageMetadata`, `buildArticleMetadata`, `buildBreadcrumbJsonLd`, etc.) and `@lib/sermonMetadata` (`buildSermonMetadata`, `buildSermonJsonLd`) with hreflang alternates from `buildLocaleAlternates()` — avoid ad-hoc inline `Metadata` objects in pages.
  3. In `CLAUDE.md` `## Documentation`:
     - Update the bullet for `code-patterns-and-conventions.md` from `validated 2026-07-20` / `payload for ICR-38` to `validated 2026-12-25` and note that the §10 baseline is now encoded in `CLAUDE.md` (`ICR-38`).
  4. Confirm zero mentions of `Headless UI`, `Heroicons`, `react-hook-form`, `@hookform/resolvers`, or `RSC pages/components` in `CLAUDE.md`.
- **Verification steps:**
  - `grep -En "Headless UI|Heroicons|react-hook-form|@hookform/resolvers|RSC pages/components" CLAUDE.md` (expect 0 matches)
  - `grep -En "LikesOutcome|useSyncExternalStore|sermonMetadata|Fetch-in-page|Locale layout|RSC pages/layout|leaf|\\.service\\.ts|\\.adapter\\.ts|\\.template\\.ts|\\*Variants|Readonly<>" CLAUDE.md` (expect matches for all items)
  - `pnpm format:check && pnpm lint && pnpm type-check`
- **Commit message:** `docs(ICR-38): encode remaining §10 conventions in CLAUDE.md`

## Checkpoint 2 — Refresh `docs/architecture/code-patterns-and-conventions.md` (AC2)

- **Files touched:**
  - `docs/architecture/code-patterns-and-conventions.md`
- **Work:**
  1. Update header metadata (`**Validated:** 2026-12-25`), section heading (`## Validation status & ticket map (2026-12-25)`), internal links (`#validation-status--ticket-map-2026-12-25`), and footer snapshot note.
  2. Add all post-2026-07-20 resolutions to `### ✅ Resolved since 2026-06-22 — do NOT re-fix`:
     - `§3` / `§9` / `§11.1` UI seam & design-system convergence (`ICR-240`, `ICR-241`, `ICR-37`, `ICR-244`, `ICR-247`–`ICR-251`; note `buildOgImage` `||` remains a minor quirk).
     - `§11.10` Hardcoded `"website"` DB name (`ICR-153` — `getWebsiteDb(client)` in `database.service.ts`; `COLLECTIONS` and `SITE_CONTENT_CACHE_TAG` in `@idcr/content`).
     - `§6.3` MongoDB `maxPoolSize` (`ICR-157`).
     - `§5.4` Typed `/api/subscribe` response contract (`ICR-152` — `subscribe.types.ts` + `subscribe.types.test-d.ts`).
     - `§4` `ShareButton` `useSyncExternalStore` hydration check (`ICR-99`; runtime-zone #418s in `ICR-103`).
     - `§3.5` Framer Motion `LazyMotion` + `m` isolation (`ICR-27`).
     - Repo-wide Prettier formatting and local `format:check` gate (`ICR-134`).
     - `§10` Convention baseline encoded in `CLAUDE.md` (`ICR-38`).
  3. Replace `### 🔴 Still open` with an accurate `### 🟡 Remaining live observations & open tickets` table reflecting live `main`:
     - Remaining live observations (no active cleanup ticket): sequential getters in home page (4) and locale layout (3) (`ICR-31`/`ICR-42` canceled); `contact.service.ts` still throws while `like.service.ts` returns `LikesOutcome`; **6** API routes in `apps/web/src/app/api/` (`cron/likes-retention`, `likes`, `preview`, `preview/exit`, `revalidate`, `subscribe`) with mixed `NextRequest`/`Request` and `NextResponse.json`/`Response`; inline `Metadata` in `predicas/page.tsx` and `[topic]/page.tsx`; `buildOgImage` `||` in `apps/web/lib/metadata.ts` lines 42–43.
     - Open tickets: `ICR-102` (Todo — relocate `PostActions`/`LikeButton`/`ShareButton` out of `blog-post-details/`), `ICR-24` (CMS-driven `/who-is-jesus` page), and **`ICR-182`** (remains open / In Testing in `apps/admin` after `PR #214` reverted `PR #202` `cbf5f7e`).
  4. Refresh `### 🆕 New findings` (remove stale `"to unify under ICR-34"` from item 5), `### Finding → ticket map`, and all stale inline status notes + §10/§11 annotations (`§2.3`, `§3.2`, `§5.2`, `§5.4`, `§5.6`, `§6.3`, `§6.4`, `§8.2`, `§8.5`, `§9`, `§10`, `§11`):
     - Zero occurrences of `Contentful`.
     - Zero references to closed `ICR-34`, `ICR-35`, or `ICR-36`.
     - Remove non-existent `ICR-96` citations on lines 39, 152, and 525 while keeping `ICR-20` (Backlog) for the future Landing Page resolver.
     - Zero already-resolved tickets (`ICR-153`, `ICR-99`, `ICR-37`, `ICR-23`, `ICR-30`, `ICR-32`, `ICR-33`, `ICR-152`, `ICR-157`, `ICR-38`) listed as open.
     - API route count corrected from 5/7 to **6**.
- **Verification steps:**
  - `grep -En "ICR-34|ICR-35|ICR-36|ICR-96|Contentful|2026-07-20" docs/architecture/code-patterns-and-conventions.md` (expect 0 matches)
  - `grep -n "ICR-20" docs/architecture/code-patterns-and-conventions.md` (expect matches — `ICR-20` preserved as Backlog)
  - `grep -n "ICR-182" docs/architecture/code-patterns-and-conventions.md` (expect match noting `PR #214` revert)
  - `pnpm format:check && pnpm lint && pnpm type-check`
- **Commit message:** `docs(ICR-38): refresh code-patterns-and-conventions validation status`

## Checkpoint 3 — Land pending owner brief entries, remove `## Lessons` from `owner-brief.md`, update `docs/product/README.md`, and preserve lessons in `<mainRepoRoot>/tasks/lessons.md` (AC3)

- **Files touched:**
  - `docs/product/owner-brief.md`
  - `docs/product/README.md`
  - `<mainRepoRoot>/tasks/lessons.md` (gitignored, local-only, **never committed**)
- **Work:**
  1. In `docs/product/owner-brief.md`:
     - Update the intro paragraph to remove `"and lessons from autonomous runs"` and note that lessons live in `tasks/lessons.md` (canon rule 15).
     - Keep all 8 existing `## Standing answers` bullets verbatim, and append all **6** pending standing answers cleanly (full text recovered from Linear comments on `ICR-247`–`ICR-251` and `owner-brief-pending.md` for `ICR-244`; zero doubled `ICR-NNN:` prefixes; zero `…` truncations):
       - `2026-12-11 ICR-247`: Type scale keeps every current `Typography` variant (`h1`–`h6`, `body`, `body1`, `body2`, `caption`, `overline`, `blockquote`) with no website call-site or pixel change; document them as the scale and add `display`, `small`, and a new 11px `2xs` step (admin media-picker `text-[10px]` badge folds into `2xs`). Visual QA captures staging screenshots of `/`, `/community`, `/blog/[slug]`, and `/predicas/[slug]` (light + dark, 1440px + 375px) before merge and compares staging after merge against them. `Spinner` takes its screen-reader text as a prop (keeping `@idcr/ui` free of `next-intl`); `IconCard` stays app-local because it depends on website motion components.
       - `2026-12-11 ICR-248`: Start in parallel with `ICR-247`; rebase on `main` and merge only after `ICR-247` merges. Shared `ThemeToggle` keeps each app's current look via variants (website ghost icon with hero see-through style via `className`, website mobile-menu labeled button, admin outline icon), plus a 44px hit target on coarse pointers and no other visible change. Browser QA runs on both web and admin previews pre-merge (light + dark, desktop + mobile, staging as font baseline) and checks staging again after merge.
       - `2026-12-11 ICR-249`: Shadows use three named levels `card`/`raised`/`overlay` at existing `shadow-sm`/`md`/`lg` values (`xl` folds into `overlay`, dark mode unchanged). Every `z-*` utility uses a named layer, including in-component `base`/`raised`. `Spinner` keeps turning under reduced motion (essential motion); website entrance animations render their final state at once with no opacity fade under reduced motion. AC4 on staging admin triggers a toast through a non-writing action if available, else proves stacking with a live probe (computed `z-index` + `elementFromPoint`, following `ICR-240`). Motion wrapper stays in `apps/web`; inline durations/easings map to nearest tokens; new tokens mirror into `tasks/specs/design-system/styles.css`.
       - `2026-12-11 ICR-250`: QA depth is heavy on the admin preview before merge (light + dark, desktop + 375px, standing staging QA account). Confirmations and failures after save, delete, invite, or role change become toasts (`ToastProvider` mounted in admin layout); fix-before-resubmit errors (error summary, field errors, login error) stay inline as `Notice`. Add `loading.tsx` skeletons for dashboard, users, roles, every content list (posts, sermons, authors, topics, verses, media), and content editors (sermon editor included); none on auth or not-found pages. Use `Pagination`/`SegmentedToggle` only where already hand-rolled. Build standalone `Tooltip` on the Radix primitive used by `SidebarTooltipItem`, applied to icon-only admin buttons (editor toolbar, row actions) only. Brand-mark exception covers logo artwork only (recorded in `design-system.md`); admin not-found `text-white` becomes `text-primary-foreground` via `Button`.
       - `2026-12-12 ICR-251`: Catalog lives in `apps/web` and returns 404 when `VERCEL_ENV` is `production`; screenshot baselines are generated and compared inside the official Playwright Docker image (one documented local command, same image in CI); the 14 static HTML mock-ups stay in place, marked historical by a README note. Screenshot and axe tests run against a local build in CI with no sign-in or secrets.
       - `2026-12-24 ICR-244`: **Local-only CI everywhere (`ICR-262` landed):** All `.github/workflows/*.yml` files are manual `workflow_dispatch`-only; validate every ticket via `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` (`docs/architecture/local-checks.md`) and never add automatic `pull_request` / `push` triggers to `.github/workflows/*.yml`.
     - Keep all 8 existing `## Rulings made on the owner's behalf` bullets verbatim, and append all **16** pending rulings cleanly from `<mainRepoRoot>/.yoke/runs/*/rulings.md` (concise complete entries matching the existing `owner-brief.md` bullet format, including `Cites ...`, zero `…` truncations):
       1. `2026-12-11 ICR-250`: AC3 empty lists proven live with a no-match search; content toasts by source and tests (picked between two readings).
       2. `2026-12-12 ICR-257`: Land `5700cc6` by cherry-pick under the `ICR-257` key; `@idcr/web` patch changeset; AC3 load test is a documented command, not a committed script.
       3. `2026-12-12 ICR-257`: Avatar screenshot wait added to fix a load flake that blocked AC3.
       4. `2026-12-24 ICR-182`: Keep server-side `deleteUser` + `createUser` for unverified unlinked Firebase orphans with Mongo UID fence and post-fence `getUser` check (picked between two readings).
       5. `2026-12-24 ICR-30`: Add `"sideEffects": false` to `packages/content/package.json` to prevent +34.4 KB client bundle Zod leak.
       6. `2026-12-24 ICR-168`: Remove stale footer version display instead of rendering build SHA (picked between two readings).
       7. `2026-12-24 ICR-152`: Subscribe response contract lives in one shared type-only module, not route-local (picked between two readings).
       8. `2026-12-24 ICR-152`: `SubscribeResult` may stay as the form's UI-state type; only its body fields derive from the shared contract (picked between two readings).
       9. `2026-12-24 ICR-152`: Risk hint raised to sensitive (diff touches `apps/web/src/app/api/**` and `apps/web/src/service/**`).
       10. `2026-12-24 ICR-152`: Subscribe route passes per-branch member types to `NextResponse.json`, plus a union return annotation (picked between two readings).
       11. `2026-12-24 ICR-152`: AC4 proven by a committed type-assertion file plus a run-notes red/revert (picked between two readings).
       12. `2026-12-24 ICR-152`: Add a characterisation unit test for the client `subscribe()`.
       13. `2026-12-24 ICR-152`: No Playwright spec; end-to-end check is an API probe of the 400 paths only.
       14. `2026-12-24 ICR-152`: AC4 live red is `TS2561` (did-you-mean excess-property) for the `messagekey` typo.
       15. `2026-12-25 ICR-268`: Cancel `ICR-268` (false-positive finding; zero findings hold) (picked between two readings).
       16. `2026-12-25 ICR-267`: Cancel `ICR-267` (false-positive finding; zero findings hold) (picked between two readings).
     - Delete the entire `## Lessons` section from `docs/product/owner-brief.md` and update `**Last reviewed:**` to `2026-12-25`.
  2. In `docs/product/README.md`:
     - Update bullet 7 (`owner-brief.md`) to remove `"and lessons from autonomous runs"` without changing `**Last reviewed:**`.
  3. In `<mainRepoRoot>/tasks/lessons.md` (gitignored — do NOT stage or commit):
     - Verify `## ICR-240 (2026-12-09)` is already present (keep as-is).
     - Append `## ICR-241 (2026-12-10)` (migrated from `docs/product/owner-brief.md`).
     - Append `## ICR-247 (2026-12-11)` (migrated from `owner-brief-pending.md`, stripping doubled `ICR-247:` prefix).
     - Record an `## ICR-38 (2026-12-25)` lesson entry if a non-obvious pitfall surfaced during implementation (or confirm nothing new learned per canon rule 15).
  4. Do NOT touch `<mainRepoRoot>/.yoke/runs/_project/owner-brief-pending.md`.
- **Verification steps:**
  - `grep -n "^## Lessons" docs/product/owner-brief.md` (expect 0 matches)
  - `grep -En "…|ICR-[0-9]+: ICR-[0-9]+:" docs/product/owner-brief.md` (expect 0 matches)
  - `grep -En "^## ICR-(240|241|247)" "<mainRepoRoot>/tasks/lessons.md"` (expect 3 matches)
  - `git -C "<mainRepoRoot>" status --porcelain` (expect empty — `tasks/lessons.md` is gitignored)
  - `pnpm format:check && pnpm lint && pnpm type-check`
- **Commit message:** `docs(ICR-38): land pending owner brief entries and enforce canon rule 15`

## Checkpoint 4 — Final verification & diff audit (AC4)

- **Files touched:** None (verification-only checkpoint; no changeset per `docs/architecture/versioning.md`; no Playwright e2e spec for a docs-only ticket).
- **Verification steps:**
  1. Run `pnpm format:check`, `pnpm lint`, `pnpm type-check`, and `pnpm test:local` in the worktree — all must exit `0`.
  2. Inspect `git diff --stat origin/main...HEAD` to confirm only `CLAUDE.md`, `docs/architecture/code-patterns-and-conventions.md`, `docs/product/owner-brief.md`, `docs/product/README.md`, and `tasks/specs/ICR-38-*` changed (zero runtime files, zero staged `tasks/lessons.md`).
  3. Inspect `git diff origin/main...HEAD` for accidental Prettier Markdown corruption (intra-word `**`, flipped `/_` globs, stray `…` truncations).
- **Commit message:** None (verification-only checkpoint).
