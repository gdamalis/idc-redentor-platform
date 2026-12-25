# ICR-38: Encode remaining convention baseline in `CLAUDE.md` & refresh `code-patterns-and-conventions.md`

## Acceptance criteria reading

1. **AC1 — `CLAUDE.md` § Code Conventions explicitly encodes the remaining §10 conventions (fetch-in-page, RSC-by-default with client boundary at the leaf, locale-layout chrome ownership, `useSyncExternalStore`, metadata builders, naming suffix conventions, and discriminated-union failure returns per `LikesOutcome`) with zero stale `Headless UI` / `Heroicons` / `react-hook-form` / `@hookform/resolvers` mentions:**
   - Update `CLAUDE.md` `### Content & data paths` (line 107) in the ASCII diagram from `→ RSC pages/components` to `→ RSC pages/layout` so it aligns with the fetch-in-page rule.
   - Update `CLAUDE.md` `## Code Conventions` to:
     - Cite `apps/web/src/service/like.service.ts` (`LikesOutcome`) explicitly in the **Functional-first** bullet as the canonical discriminated-union failure-return pattern (`{ ok: true; ... } | { ok: false; reason: ... }`), and encode the §10 #6 factory + adapter + `interface` + env-switch pattern for pluggable integrations (per `apps/web/src/service/mailing.service.ts`).
     - Tighten the **RSC-first** bullet (`CLAUDE.md:149`) to encode §10 #2 explicitly: RSC-by-default — add `'use client'` only when a component needs a React hook or browser API (i18n alone on the server is not a reason), pushing the client boundary to the leaf (keeping error boundaries and Suspense for async work).
     - Extend the **Naming** bullet (`CLAUDE.md:152`) to encode §10 #9's naming suffix and prop conventions explicitly: `get*` (`get*.ts`) for content getters in `apps/web/lib/content/`, `*.service.ts`, `*.adapter.ts`, `*.template.ts`, `*Variants` for CVA helpers, `on*` callback props, and `Readonly<>` page/metadata props (alongside the existing auxiliary-verb booleans, `handle*` event handlers, lowercase-dash directories, and named exports for components).
     - Add explicit, concise bullets encoding the four remaining unwritten §10 conventions:
       1. **Fetch-in-page, render-in-component:** RSC pages (and the locale layout for shared chrome) fetch content via `@lib/content/*` getters and pass typed props (`content`, `posts`, `sermons`) down; presentational components never fetch CMS content.
       2. **Locale layout owns `<html>`/`<body>`, providers, and chrome:** `apps/web/src/app/[locale]/layout.tsx` renders `<html>`/`<body>`, fonts, providers (`ThemeProvider`, `NextIntlClientProvider`), GTM/consent/analytics, and site chrome (nav, footer, subscribe banner) fetched once; `apps/web/src/app/layout.tsx` stays bare (no `<html>`/`<body>`, mounting only `ThemeHeadBridge` + `{children}`).
       3. **SSR-safe browser-only reads via `useSyncExternalStore`:** use `useSyncExternalStore` with an explicit server snapshot (e.g. `apps/web/src/hooks/use-consent-preference.ts`, `apps/web/src/components/features/blog-post-details/ShareButton.tsx`) whenever client code reads browser-only APIs (`localStorage`, `navigator.share`), preventing hydration mismatches.
       4. **SEO metadata via builders:** construct page, article, and sermon metadata and JSON-LD through `@lib/metadata` (`buildPageMetadata`, `buildArticleMetadata`, `buildBreadcrumbJsonLd`, etc.) and `@lib/sermonMetadata` (`buildSermonMetadata`, `buildSermonJsonLd`) with hreflang alternates from `buildLocaleAlternates()`; avoid ad-hoc inline `Metadata` objects in pages.
   - Update `CLAUDE.md` `## Documentation` entry for `code-patterns-and-conventions.md` (currently citing `validated 2026-07-20` and "`§10` list is the payload for `ICR-38`") to reflect the `2026-12-25` refresh and note that the §10 baseline is now encoded in `CLAUDE.md` (`ICR-38`).
   - Confirm zero occurrences of `Headless UI`, `Heroicons`, `react-hook-form`, or `@hookform/resolvers` anywhere in `CLAUDE.md`.

2. **AC2 — `docs/architecture/code-patterns-and-conventions.md` validation table and finding→ticket map match current `main` (zero stale claims about Contentful, `ICR-153`, `ICR-34`/`35`/`36`, or already-resolved items):**
   - Refresh the top metadata banner, section heading (`## Validation status & ticket map (2026-12-25)`), internal anchors (`#validation-status--ticket-map-2026-12-25`), and footer note from `2026-07-20` to `2026-12-25` (post-`ICR-207`, post-`ICR-37`, post-`P-ICR-10`).
   - Update `### ✅ Resolved since 2026-06-22 — do NOT re-fix` to include every finding landed on `main`:
     - `§3`, `§9`, `§11.1` UI seam & design system convergence (`ICR-240` / `ICR-241` / `ICR-37` / `ICR-244` / `ICR-247`–`ICR-251`), noting `buildOgImage` `||` remains a minor quirk.
     - `§11.10` Hardcoded `"website"` DB name (`ICR-153` — replaced by `getWebsiteDb(client)` in `apps/web/src/service/database.service.ts`; `COLLECTIONS` and `SITE_CONTENT_CACHE_TAG` centralized in `@idcr/content`).
     - `§6.3` Uncapped MongoDB connection pool (`ICR-157` — `maxPoolSize` capped in `MONGODB_OPTIONS`).
     - `§5.4` Untyped `/api/subscribe` JSON response (`ICR-152` — shared type-only `SubscribeResponseBody` union in `apps/web/src/service/subscribe.types.ts` with `subscribe.types.test-d.ts`).
     - `§4` Suspected `ShareButton` `useSyncExternalStore` React #418 hydration mismatch (`ICR-99` — proven hydration-safe; runtime-zone #418s fixed in `ICR-103`).
     - `§3.5` Framer Motion bundle isolation (`ICR-27` — `LazyMotion` + `m` via `@src/components/ui/motion`, ESLint-enforced).
     - Repo-wide Prettier formatting and local format gate (`ICR-134`).
     - `§10` Encoding the convention baseline in `CLAUDE.md` (`ICR-38`).
   - Replace the stale `### 🔴 Still open` table with an accurate post-`P-ICR-10` status table separating:
     - **Remaining live observations with no active cleanup ticket** (sequential getter fetches in home page [4 calls] and locale layout [3 calls] after `ICR-31`/`ICR-42` were canceled; `contact.service.ts` still throws while `like.service.ts` returns `LikesOutcome`; 6 live API routes in `apps/web/src/app/api/` — `cron/likes-retention`, `likes`, `preview`, `preview/exit`, `revalidate`, `subscribe` — with mixed `NextRequest`/`Request` and `NextResponse.json`/`Response`; inline `Metadata` in `predicas/page.tsx` and `[topic]/page.tsx`; `buildOgImage` `||` in `apps/web/lib/metadata.ts` lines 42–43).
     - **Genuinely open tickets** (`ICR-102` Todo — relocate blog action components out of `blog-post-details/`; `ICR-24` — CMS-driven `/who-is-jesus` page; `ICR-182` — remains open / In Testing in `apps/admin` after `PR #214` reverted `PR #202` `cbf5f7e`).
   - Refresh `### 🆕 New findings`, `### Finding → ticket map`, and all stale inline `> **Status ...:**` banners plus §10/§11 status annotations (`§2.3`, `§3.2`, `§5.2`, `§5.4`, `§5.6`, `§6.3`, `§6.4`, `§8.2`, `§8.5`, `§9`, `§10`, `§11`) so there are **zero** occurrences of `Contentful`, **zero** references to closed `ICR-34`, `ICR-35`, or `ICR-36`, **zero** references to non-existent `ICR-96` (remove `ICR-96` on lines 39, 152, and 525 while keeping `ICR-20` as Backlog), **zero** claims that `ICR-153`, `ICR-99`, `ICR-37`, `ICR-23`, `ICR-30`, `ICR-32`, `ICR-33`, `ICR-152`, `ICR-157`, or `ICR-38` are still open, and the live API route count is accurately reported as **6** (not 5 or 7).

3. **AC3 — All pending `Standing answers` and `Rulings made on the owner's behalf` from `.yoke/runs/_project/owner-brief-pending.md` are landed in `docs/product/owner-brief.md`, `docs/product/owner-brief.md` carries zero `## Lessons` section (canon rule 15), and `ICR-240`/`ICR-241`/`ICR-247` lessons are preserved in `tasks/lessons.md`:**
   - Update `docs/product/owner-brief.md`:
     - Update the intro paragraph to remove `"and lessons from autonomous runs"` (noting lessons live in `tasks/lessons.md` per canon rule 15).
     - Keep all 8 existing `## Standing answers` entries verbatim and append all **6** pending standing answers from `<mainRepoRoot>/.yoke/runs/_project/owner-brief-pending.md` (`ICR-247`, `ICR-248`, `ICR-249`, `ICR-250`, `ICR-251`, `ICR-244`), using complete untruncated text recovered from the authoritative Linear planning comments (for `ICR-247`–`ICR-251`) and the pending file (for `ICR-244`), stripping doubled `ICR-NNN:` prefixes and eliminating every mid-word `…` truncation.
     - Keep all 8 existing `## Rulings made on the owner's behalf` entries verbatim and append all **16** pending rulings from `<mainRepoRoot>/.yoke/runs/_project/owner-brief-pending.md` (`ICR-250`, `ICR-257` ×2, `ICR-182`, `ICR-30`, `ICR-168`, `ICR-152` ×8, `ICR-268`, `ICR-267`), using complete untruncated summaries recovered from `<mainRepoRoot>/.yoke/runs/*/rulings.md` in the existing dated-bullet format (`- YYYY-MM-DD ICR-NNN: **Title** [(picked between two readings)]. Summary. Cites ...`) with zero mid-word `…` truncations.
     - Remove the `## Lessons` section completely from `docs/product/owner-brief.md` (zero `## Lessons` heading, zero lesson items) and bump `**Last reviewed:**` to `2026-12-25`.
   - Preserve lessons in `<mainRepoRoot>/tasks/lessons.md` (gitignored per `.gitignore:55` — never staged or committed):
     - Confirm `## ICR-240 (2026-12-09)` is already present in `<mainRepoRoot>/tasks/lessons.md` (do not duplicate).
     - Append `## ICR-241 (2026-12-10)` (migrated from `docs/product/owner-brief.md`) to `<mainRepoRoot>/tasks/lessons.md`.
     - Append `## ICR-247 (2026-12-11)` (migrated from `<mainRepoRoot>/.yoke/runs/_project/owner-brief-pending.md`, stripping the doubled `ICR-247:` prefix) to `<mainRepoRoot>/tasks/lessons.md`.
   - Update `docs/product/README.md` line 19 to remove `"and lessons from autonomous runs"` from the `owner-brief.md` description so it stays aligned with canon rule 15 (leaving `docs/product/README.md`'s `Last reviewed` date unchanged per its own maintenance note).
   - Leave `<mainRepoRoot>/.yoke/runs/_project/owner-brief-pending.md` intact during the PR (emptied only after merge per yoke's `orchestrate` landing rule).

4. **AC4 — `pnpm format:check`, `pnpm lint`, and `pnpm type-check` pass:**
   - Run `pnpm format:check`, `pnpm lint`, and `pnpm type-check` in the worktree (plus full `pnpm test:local` for local verification) and confirm zero errors or formatting drift (explicitly checking Markdown diffs for unbackticked globs/underscores per the `ICR-134` lesson).

### Out of scope

- `docs/architecture/design-system.md` refresh (completed in `ICR-244`).
- Any runtime code changes across `apps/web`, `apps/admin`, or `packages/*` (strictly a docs-only pass).
- Fixing remaining observed live quirks in code (`buildOgImage` `||`, sequential page/layout getters, inline `Metadata` in `predicas`/`[topic]`, `contact.service` throw vs. `LikesOutcome`).
- Modifying or emptying `<mainRepoRoot>/.yoke/runs/_project/owner-brief-pending.md` before `ICR-38` merges to `main`.

## Files to add or change, and tests

### Documentation files (committed in worktree)

- **`CLAUDE.md`** (change) — Tighten `### Content & data paths` (`CLAUDE.md:107`) from `→ RSC pages/components` to `→ RSC pages/layout`; encode the remaining §10 conventions under `## Code Conventions` (tighten `RSC-first` at line 149 to `'use client'` only for a hook/browser API pushed to the leaf; extend `Naming` at line 152 with `get*`, `*.service.ts`, `*.adapter.ts`, `*.template.ts`, `*Variants`, `on*`, and `Readonly<>`; add fetch-in-page, locale-layout chrome ownership, `useSyncExternalStore`, metadata builders, and `LikesOutcome` discriminated-union cite + pluggable factory/adapter pattern); refresh the `code-patterns-and-conventions.md` description in `## Documentation`; and verify zero stale `Headless UI` / `Heroicons` / `react-hook-form` / `@hookform/resolvers` mentions.
- **`docs/architecture/code-patterns-and-conventions.md`** (change) — Refresh validation header/table (`2026-12-25`), resolved list, live observations / genuinely open tickets (`ICR-102`, `ICR-24`, `ICR-182` post-`PR #214` revert), finding→ticket map, live API route count (6), and stale inline status banners / §10–§11 annotations (zero `Contentful` mentions, zero closed `ICR-34`/`ICR-35`/`ICR-36` references, zero non-existent `ICR-96` references on lines 39/152/525 while keeping `ICR-20`, zero resolved items listed as open).
- **`docs/product/owner-brief.md`** (change) — Land all 6 pending `Standing answers` and all 16 pending `Rulings made on the owner's behalf` cleanly without mid-word truncation or doubled ticket prefixes; remove `## Lessons` and its intro mention (canon rule 15); bump `Last reviewed` to `2026-12-25`.
- **`docs/product/README.md`** (change) — Update bullet 7 (`owner-brief.md`) to remove `"and lessons from autonomous runs"` so it does not contradict canon rule 15.

### Gitignored local file (updated in `<mainRepoRoot>`, never committed)

- **`<mainRepoRoot>/tasks/lessons.md`** (append, untracked/gitignored) — Keep existing `ICR-240` entry; append `ICR-241` (from `docs/product/owner-brief.md`) and `ICR-247` (from `owner-brief-pending.md`), plus any `ICR-38` lesson if one surfaces.

### Tests (and how each fails on the old code)

- **No unit/integration/e2e test files added or modified** — this is a strictly documentation-only ticket with zero runtime code changes (declared under `## Preserves behaviour` below so `redproof` records `exempt: true`, matching the `ICR-99` precedent).
- **Verification checks (all fail on base `main` before this change, pass after):**
  1. `CLAUDE.md` check: `grep` confirms presence of `LikesOutcome`, `useSyncExternalStore`, `buildPageMetadata`/`@lib/sermonMetadata`, fetch-in-page rule, locale-layout chrome ownership, `'use client'` leaf boundary for hooks/browser APIs, naming suffix conventions (`get*`, `*.service.ts`, `*.adapter.ts`, `*.template.ts`, `*Variants`, `on*`, `Readonly<>`) in `## Code Conventions`, and `→ RSC pages/layout` in `### Content & data paths`, with zero matches for `Headless UI|Heroicons|react-hook-form|@hookform/resolvers|RSC pages/components`. _(Fails on base `main` `8c92688`: `CLAUDE.md:107` says `→ RSC pages/components`, `CLAUDE.md:149` lacks the hook/browser-API leaf boundary, `CLAUDE.md:152` lacks all file/symbol suffixes and `on*`/`Readonly<>`, and `## Code Conventions` lacks `LikesOutcome`, `useSyncExternalStore`, `@lib/sermonMetadata`, fetch-in-page, and locale-layout chrome ownership.)_
  2. `code-patterns-and-conventions.md` check: `grep` confirms zero matches for `ICR-34|ICR-35|ICR-36|ICR-96|Contentful|2026-07-20`, `ICR-20` remains present (Backlog), `ICR-153` is only under resolved items, `ICR-182` / `PR #214` is noted, and the API route count states 6. _(Fails on base `main`: base has 12+ matches for `ICR-34`/`ICR-35`/`ICR-36`, 3 matches for non-existent `ICR-96` at lines 39/152/525, `2026-07-20`, and lists `ICR-153` and `ICR-37`/`ICR-23` under Still open with route count 7.)_
  3. `owner-brief.md` & `tasks/lessons.md` check: `grep` confirms `docs/product/owner-brief.md` contains zero `## Lessons` heading, zero mid-word `…` truncations, zero doubled `ICR-[0-9]+: ICR-[0-9]+:` prefixes, all 6 pending standing answers (`ICR-247`, `ICR-248`, `ICR-249`, `ICR-250`, `ICR-251`, `ICR-244`), and all 16 pending rulings (`ICR-250`, `ICR-257` ×2, `ICR-182`, `ICR-30`, `ICR-168`, `ICR-152` ×8, `ICR-268`, `ICR-267`); and `<mainRepoRoot>/tasks/lessons.md` contains `## ICR-240`, `## ICR-241`, and `## ICR-247` while remaining untracked by git (`git status --porcelain`). _(Fails on base `main`: `owner-brief.md` contains `## Lessons` and lacks all 22 pending entries; `<mainRepoRoot>/tasks/lessons.md` lacks `ICR-241` and `ICR-247`.)_
  4. Repo gates: `pnpm format:check`, `pnpm lint`, and `pnpm type-check` exit `0`.

## Assumptions

- **Recover complete text for truncated `owner-brief-pending.md` entries instead of copying `…` fragments:** 19 of 23 lines in `.yoke/runs/_project/owner-brief-pending.md` truncate mid-word at ~422 characters with `…`, and 5 lines double the `ICR-NNN:` prefix. All 6 standing answers and all 16 rulings have complete authoritative sources in Linear planning comments (`ICR-247`–`ICR-251`) and `<mainRepoRoot>/.yoke/runs/*/rulings.md`. Landing clean, complete entries in the existing `docs/product/owner-brief.md` style prevents committing broken prose. Settled by `docs/product/owner-brief.md` (commit `7edf99a`), Linear comments on `ICR-247`–`ICR-251`, and `<mainRepoRoot>/.yoke/runs/*/rulings.md`.
- **Leave `<mainRepoRoot>/.yoke/runs/_project/owner-brief-pending.md` intact during this PR:** Yoke's landing rule (`skills/orchestrate/SKILL.md` § 4, "Land the owner brief") explicitly states: `"Empty the pending file only after that merge"`, and `.yoke/runs/` is managed outside the PR worktree so concurrent/resumed roles continue reading pending entries until `owner-brief.md` lands on `main`. Settled by `yoke/skills/orchestrate/SKILL.md` § 4.
- **Update `<mainRepoRoot>/tasks/lessons.md` locally without committing it:** `tasks/lessons.md` is gitignored (`.gitignore:55`) and absent from the worktree. Per canon rule 15 (`yoke/docs/lessons.md` and `yoke/skills/work/references/06-autonomous-runner.md` § "One lessons store"), when git ignores `config.paths.lessons`, entries are written in `<mainRepoRoot>/tasks/lessons.md` and never committed. Settled by `.gitignore:55` and `yoke/docs/lessons.md`.
- **Declare `## Preserves behaviour` for the `redproof` gate:** In `yoke.config.json`, `risk.docPaths` is `["docs/**/*.md", "README.md", "apps/*/e2e/README.md"]`, so `CLAUDE.md` and `tasks/specs/*` are classified as `runtime` by `redproof.mjs`. Because ICR-38 makes zero runtime code changes, declaring `## Preserves behaviour` matches the `ICR-99` ruling in `docs/product/owner-brief.md`. Settled by `yoke.config.json` (`risk.docPaths`), `yoke/lib/redproof.mjs`, and `docs/product/owner-brief.md` (`2026-12-09 ICR-99`).
- **No Changeset file:** `commitType` is `chore` and zero workspace packages (`apps/*`, `packages/*`) change, so no `.changeset/*.md` file is created. Settled by `docs/architecture/versioning.md`.
- **Also remove `"and lessons from autonomous runs"` from `docs/product/README.md` line 19:** Removing `## Lessons` from `docs/product/owner-brief.md` makes `docs/product/README.md`'s one-line summary of `owner-brief.md` inaccurate. Updating that line (without bumping `README.md`'s `Last reviewed` date, per its own maintenance rule) keeps the product brain internally consistent. Settled by `yoke:scribe` and `docs/product/README.md:19,33`.
- **Remove closed `ICR-34`/`ICR-35`/`ICR-36` references, non-existent `ICR-96` citations, and `Contentful` wording completely from `docs/architecture/code-patterns-and-conventions.md`:** Per ticket Context item 2 and AC2, closed `ICR-34`/`ICR-35`/`ICR-36` references are removed rather than kept in the ticket map, non-existent `ICR-96` citations on lines 39, 152, and 525 are removed while keeping `ICR-20` (Backlog), `ICR-31`/`ICR-42` are recorded as canceled (no active ticket) while accurately preserving live codebase observations (sequential page/layout fetches, `contact.service` throwing, 6 API routes, `buildOgImage` `||`, inline `Metadata` in `predicas`/`[topic]`), and `ICR-182` is explicitly noted as still open / In Testing after `PR #214` reverted `PR #202`. Settled by `ICR-38` description, live Linear statuses via `tracker.mjs`, and `main` commit `4761ec0`.

## Documents to update

- **`CLAUDE.md`** — Tighten `### Content & data paths` (`→ RSC pages/layout`), encode the remaining §10 conventions (including `RSC-first` leaf boundary, `Naming` suffixes/`on*`/`Readonly<>`, and `LikesOutcome` cite) under `## Code Conventions`, and refresh the `code-patterns-and-conventions.md` reference under `## Documentation`.
- **`docs/architecture/code-patterns-and-conventions.md`** — Refresh validation tables, ticket map, route count (6), and inline status notes to `2026-12-25` `main` truth, removing closed `ICR-34`/`ICR-35`/`ICR-36` and non-existent `ICR-96` citations (keeping `ICR-20`).
- **`docs/product/owner-brief.md`** — Land all 6 pending standing answers and 16 pending rulings; remove `## Lessons` (canon rule 15); bump `Last reviewed` to `2026-12-25`.
- **`docs/product/README.md`** — Remove `"and lessons from autonomous runs"` from the `owner-brief.md` description on line 19.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

This is a documentation-only change with zero runtime code edits; all application behaviour, routes, APIs, components, build output, and test suites across `apps/web`, `apps/admin`, and `packages/*` remain unchanged.
