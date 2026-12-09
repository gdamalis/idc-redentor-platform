# ICR-41 Implementation Plan

Spec: [`ICR-41-harden-json-ld-structured-data.md`](./ICR-41-harden-json-ld-structured-data.md)

> **Notes on repo conventions:**
>
> - Follow functional-first style (`CLAUDE.md`): no classes, `interface` over `type` for object shapes, `const` maps over enums, `??` over `||`, always `await` Next.js runtime APIs (`params`).
> - `commitType` is `feat` and `apps/web` changes, so a `minor` changeset for `@idcr/web` is included before the first gate (`docs/architecture/versioning.md`).
> - `tasks/lessons.md` is gitignored (`.gitignore`); only record a local note there if a non-obvious pitfall surfaces during implementation, never stage it.

## Checkpoint 1 — Harden JSON-LD builders in `metadata.ts` & `sermonMetadata.ts` with unit tests (AC1, AC3, AC4, AC5)

- **Files touched:**
  - `apps/web/lib/metadata.ts`
  - `apps/web/lib/sermonMetadata.ts`
  - `apps/web/lib/metadata.test.ts`
  - `apps/web/lib/sermonMetadata.test.ts`
- **Work:**
  1. In `apps/web/lib/metadata.ts`:
     - Export `getLocalizedChurchName(locale: string): string` (`"Redentor Church of Christ"` for `"en-US"`, `"Iglesia de Cristo Redentor"` otherwise) and reuse it in `buildOrganizationJsonLd`, `buildEventJsonLd`, and `buildArticleJsonLd`.
     - Update `buildArticleJsonLd` to set `publisher.name: getLocalizedChurchName(locale)` and `publisher.logo.url: `${baseUrl}${LOGO.default}``(instead of`DEFAULT_OG_IMAGE.url`).
     - Export `interface BuildEventJsonLdOptions { readonly now?: Date; }` and update `buildEventJsonLd(eventBanner, locale, options?)`:
       - Add pure helpers `parseDayOfWeek(raw: string)` (NFD + strip diacritics + lowercase + word tokenization over a `const` ES/EN weekday map → `{ weekday: number; schemaUrl: string } | null`) and `parseEventTime(raw: string)` (24h & 12h AM/PM bounds-checked → `{ hours: number; minutes: number; seconds: number } | null`).
       - Add pure helper `computeEventStartDate(eventInfo, now)` computing ISO-8601 `-03:00` `startDate`: dated (`eventInfo.date` valid calendar date + parsed `time`, or instant converted to `-03:00`, or `00:00:00-03:00`) vs. recurring (next upcoming matching weekday in `-03:00`, advancing 7 days if today's start time has passed). Omit `eventSchedule` for dated one-off events; for recurring events, emit `eventSchedule` with `byDay` derived from `parseDayOfWeek(eventInfo.dayOfWeek)` (omitted if unparseable). Never throw on invalid CMS input.
     - Export `interface BreadcrumbItem { readonly name: string; readonly path: string; }` and `buildBreadcrumbJsonLd(items: readonly BreadcrumbItem[], locale: string)` emitting `@context`, `@type: "BreadcrumbList"`, and 1-indexed `itemListElement` entries with normalized absolute `item` URLs.
  2. In `apps/web/lib/sermonMetadata.ts`:
     - Import `getLocalizedChurchName` from `./metadata` and use it for `publisher.name` in `buildSermonJsonLd` (retaining `${baseUrl}${LOGO.default}`).
  3. Expand `apps/web/lib/metadata.test.ts` and `apps/web/lib/sermonMetadata.test.ts` with comprehensive tests for dated/recurring `Event.startDate`, ES/EN `byDay` derivation, unparseable CMS text no-throw, localized `publisher.name` + `LOGO.default`, and `buildBreadcrumbJsonLd`.
- **Verification steps:**
  - `pnpm --filter @idcr/web test lib/metadata.test.ts lib/sermonMetadata.test.ts`
  - `pnpm lint`
  - `pnpm type-check`
- **Commit message:** `feat(ICR-41): harden Event startDate, localized publisher, and BreadcrumbList builders`

## Checkpoint 2 — Add breadcrumb locale keys, migrate blog/sermon pages to `<JsonLd />`, and wire `BreadcrumbList` across all 8 nested routes (AC2, AC4, AC5)

- **Files touched:**
  - `apps/web/public/locales/es-AR.json`
  - `apps/web/public/locales/en-US.json`
  - `apps/web/src/i18n/messages.test.ts`
  - `apps/web/src/app/[locale]/blog/[slug]/page.tsx`
  - `apps/web/src/app/[locale]/predicas/[slug]/page.tsx`
  - `apps/web/src/app/[locale]/community/page.tsx`
  - `apps/web/src/app/[locale]/come-meet-us/page.tsx`
  - `apps/web/src/app/[locale]/who-is-jesus/page.tsx`
  - `apps/web/src/app/[locale]/blog/page.tsx`
  - `apps/web/src/app/[locale]/predicas/page.tsx`
  - `apps/web/src/app/[locale]/[topic]/page.tsx`
  - `apps/web/src/components/shared/json-ld/JsonLd.test.tsx` (new)
- **Work:**
  1. Add `common.come-meet-us` (`"Vení a Conocernos"` / `"Come to Meet Us"`) and `common.who-is-jesus` (`"¿Quién es Jesús?"` / `"Who is Jesus?"`) to `apps/web/public/locales/{es-AR,en-US}.json`, and assert both keys in `apps/web/src/i18n/messages.test.ts`.
  2. In `apps/web/src/app/[locale]/blog/[slug]/page.tsx` and `apps/web/src/app/[locale]/predicas/[slug]/page.tsx`, replace raw `<script type="application/ld+json" dangerouslySetInnerHTML=... />` with `<JsonLd data={jsonLd} />` and render `<JsonLd data={breadcrumbJsonLd} />` (3-level trail: Home → Blog/Sermons → item title with `seoTitle` fallback).
  3. Wire `<JsonLd data={buildBreadcrumbJsonLd(...)} />` on the remaining six nested pages: `community`, `come-meet-us`, `who-is-jesus` (upgraded to `async` with `await params` + `setRequestLocale(locale)` while preserving its stub DOM), `blog`, `predicas`, and `[topic]` (using `topicData.name` and `topicData.slug`).
  4. Add `apps/web/src/components/shared/json-ld/JsonLd.test.tsx` verifying:
     - `<JsonLd />` escapes `<` (`</script>`, `<!--`), U+2028, and U+2029 while parsing cleanly with `JSON.parse()`.
     - Zero files in `apps/web/src/` other than `src/components/shared/json-ld/JsonLd.tsx` contain raw `application/ld+json` `<script>` tags.
     - All 8 nested route files import and render `buildBreadcrumbJsonLd` via `<JsonLd />`.
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/components/shared/json-ld/JsonLd.test.tsx src/i18n/messages.test.ts`
  - `pnpm lint`
  - `pnpm type-check`
- **Commit message:** `feat(ICR-41): use JsonLd on blog/sermons and render BreadcrumbList on nested routes`

## Checkpoint 3 — Update SEO & product docs, add `@idcr/web` changeset, record any lessons, and run full local verification stack (AC6, AC8)

- **Files touched:**
  - `docs/architecture/seo-and-metadata.md`
  - `docs/product/scope-and-boundaries.md`
  - `docs/product/ai-era-strategy.md`
  - `.changeset/icr-41-harden-json-ld.md` (new)
  - (`tasks/lessons.md` — gitignored; update locally only if a non-obvious pitfall occurs, never stage)
- **Work:**
  1. Refresh `docs/architecture/seo-and-metadata.md`: document all exported functions in `lib/metadata.ts` (`buildPageMetadata`, `buildArticleMetadata`, `getLocalizedChurchName`, `buildOrganizationJsonLd`, `buildEventJsonLd`, `buildArticleJsonLd` as `BlogPosting`, `buildBreadcrumbJsonLd`), add `lib/sermonMetadata.ts` (`buildSermonMetadata`, `buildSermonJsonLd`, `formatIsoDuration`), document `<JsonLd />` XSS escaping, correct the stale `buildPageMetadata` fallback note, and update `Current state vs. roadmap` to reflect all shipped JSON-LD types.
  2. Update shipped-status notes in `docs/product/scope-and-boundaries.md` (remove `BreadcrumbList` from DEFERRED) and `docs/product/ai-era-strategy.md` (mark `BreadcrumbList` ✅ shipped).
  3. Add `.changeset/icr-41-harden-json-ld.md` with `"@idcr/web": minor` and a concise summary of ICR-41.
  4. Run the full local verification stack.
- **Verification steps:**
  - `pnpm type-check`
  - `pnpm lint`
  - `pnpm test:local`
  - `pnpm build:local`
- **Commit message:** `docs(ICR-41): refresh SEO structured-data docs and add web changeset`

## Checkpoint 4 — End-to-end / live browser verification (AC2, AC4, AC7)

- **Files touched:** None (executed against the PR's Vercel preview deployment `qa.env.preview` pre-merge and `qa.env.staging` post-merge; no committed Phase 1 Playwright specs).
- **Verification steps:**
  1. Load `/es-AR/come-meet-us` and `/en-US/come-meet-us`; extract all `<script type="application/ld+json">` blocks and confirm every block parses cleanly via `JSON.parse()` with:
     - `Church` JSON-LD localized per locale.
     - `Event` JSON-LD carrying a valid ISO-8601 `startDate` with `-03:00` offset and `eventSchedule.byDay` matching the event's day of week (for recurring events).
     - `BreadcrumbList` with localized Home + Come Meet Us labels and valid absolute URLs.
  2. Load a published blog post (`/es-AR/blog/[slug]` and `/en-US/blog/[slug]`) and a published sermon (`/es-AR/predicas/[slug]` and `/en-US/predicas/[slug]`); confirm:
     - `BlogPosting` and `Article` JSON-LD parse cleanly with localized `publisher.name` (`"Iglesia de Cristo Redentor"` / `"Redentor Church of Christ"`) and `publisher.logo.url` ending in `/assets/img/redentor_logo.png`.
     - 3-level `BreadcrumbList` (Home → Blog/Sermons → item title) renders with localized labels and valid absolute URLs.
     - Raw HTML of `<script type="application/ld+json">` contains no unescaped `<` characters.
  3. Load `/es-AR/community`, `/en-US/community`, `/es-AR/blog`, `/en-US/blog`, `/es-AR/predicas`, `/en-US/predicas`, `/es-AR/who-is-jesus`, `/en-US/who-is-jesus`, and a topic route (`/es-AR/privacidad`, `/en-US/privacy`); confirm each emits a valid `BreadcrumbList` with localized labels and absolute URLs.
- **Commit message:** None (verification-only checkpoint).
