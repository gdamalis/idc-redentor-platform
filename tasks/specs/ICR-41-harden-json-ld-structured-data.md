# ICR-41: Harden JSON-LD structured data (Event startDate, BreadcrumbList, XSS escaping, publisher consistency & SEO docs)

## Acceptance criteria reading

1. **AC1 — `buildEventJsonLd()` emits valid ISO-8601 `startDate` with `-03:00` offset and derives `eventSchedule.byDay` from `eventInfo.dayOfWeek`:**
   Update `buildEventJsonLd(eventBanner, locale, options?)` in `apps/web/lib/metadata.ts` (accepting an optional third parameter `options?: BuildEventJsonLdOptions` with `readonly now?: Date`, defaulting to `new Date()`, so callers stay backward-compatible and tests are deterministic) to:
   - **Parse `eventInfo.dayOfWeek` into a weekday (`0`–`6`) and Schema.org day URI (`https://schema.org/Sunday` … `https://schema.org/Saturday`)** via a pure helper (`parseDayOfWeek`) using NFD diacritic stripping, lowercasing, and word-boundary tokenization over a `const` lookup map covering Spanish and English singular/plural forms and common abbreviations (e.g. `domingo`/`domingos`/`dom`/`sunday`/`sundays`/`sun`, `miércoles`/`miercoles`/`wednesday`/`wednesdays`, `sábado`/`sábados`/`sabado`/`sabados`/`saturday`/`saturdays`, plus phrases such as `"Todos los domingos"` or `"Every Wednesday"`). Never hardcode `https://schema.org/Sunday`.
   - **Parse `eventInfo.time` into `{ hours, minutes, seconds }`** via a pure helper (`parseEventTime`) supporting 24-hour (`"17:00"`, `"9:30"`, `"17:00:00"`, `"17:00 hs"`, `"17hs"`, `"17:00 - 19:00"`) and 12-hour (`"5:00 PM"`, `"5:00pm"`, `"10:30 AM"`, `"5 PM"`) formats with strict bounds validation (`0 <= hours <= 23`, `0 <= minutes <= 59`, `0 <= seconds <= 59`).
   - **Compute `startDate` in Argentina Standard Time (`-03:00`, fixed UTC-3, no DST)** without depending on the host runtime timezone:
     - **Dated events (`eventInfo.date` non-empty):** Validate the leading calendar date `YYYY-MM-DD` (confirming round-trip calendar validity via `Date.UTC`). When `parseEventTime(eventInfo.time)` succeeds, emit `${YYYY}-${MM}-${DD}T${HH}:${MM}:${SS}-03:00`. If `eventInfo.time` is empty/unparseable and `eventInfo.date` carries a full ISO-8601 datetime (`T` + offset/`Z`), format that instant at `-03:00`; otherwise fall back to `${YYYY}-${MM}-${DD}T00:00:00-03:00`. Omit `eventSchedule` for dated one-off events (do not falsely emit `repeatFrequency: "P1W"`).
     - **Recurring events (`eventInfo.date` null/empty):** When `dayOfWeek` resolves to a weekday (`0`–`6`), convert `now` to Buenos Aires wall clock (`new Date(now.getTime() - 3 * 60 * 60 * 1000)` read via `getUTC*` getters), compute `daysAhead = (targetWeekday - curDow + 7) % 7`, advance by `7` when `daysAhead === 0` and the current `-03:00` time-of-day is strictly past the event start time (`curSecs > eventSecs`), compute the target calendar date via `Date.UTC(curYear, curMonth, curDay + daysAhead)` (handling month/year/leap-year rollovers), and emit `${YYYY}-${MM}-${DD}T${HH}:${MM}:${SS}-03:00` (defaulting time to `00:00:00` if `eventInfo.time` is unparseable). Emit `eventSchedule` with `@type: "Schedule"`, `startTime: eventInfo.time`, `repeatFrequency: "P1W"`, and `byDay` set to the derived Schema.org weekday URI.
     - **Unparseable CMS values:** Never throw in SSR. If `eventInfo.date` is invalid/absent and `eventInfo.dayOfWeek` cannot be mapped to a weekday, omit `startDate` and omit `byDay` on `eventSchedule` rather than fabricating `Sunday` or an invalid date.

2. **AC2 — Blog post and sermon detail pages render JSON-LD via `<JsonLd />` (zero raw `application/ld+json` `<script>` tags remain in `apps/web/src/`):**
   Replace the raw `<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />` tags in `apps/web/src/app/[locale]/blog/[slug]/page.tsx` and `apps/web/src/app/[locale]/predicas/[slug]/page.tsx` with `<JsonLd data={jsonLd} />` imported from `@src/components/shared/json-ld`. Every JSON-LD script in `apps/web/src/` routes through `<JsonLd />`, which escapes `<`, U+2028, and U+2029.

3. **AC3 — `buildArticleJsonLd()` and `buildSermonJsonLd()` localize `publisher.name` and both use `${baseUrl}${LOGO.default}`:**
   Extract an exported pure helper `getLocalizedChurchName(locale: string): string` in `apps/web/lib/metadata.ts` returning `"Redentor Church of Christ"` for `"en-US"` and `"Iglesia de Cristo Redentor"` otherwise (`es-AR`), and reuse it across `buildOrganizationJsonLd`, `buildEventJsonLd`, `buildArticleJsonLd`, and `buildSermonJsonLd` (in `apps/web/lib/sermonMetadata.ts`). Update `buildArticleJsonLd()` so `publisher.logo.url` uses `${baseUrl}${LOGO.default}` (`/assets/img/redentor_logo.png`) instead of `${baseUrl}${DEFAULT_OG_IMAGE.url}`, matching `buildSermonJsonLd()`.

4. **AC4 — `buildBreadcrumbJsonLd()` implemented in `apps/web/lib/metadata.ts` and rendered via `<JsonLd />` on all 8 nested routes in both locales:**
   Add `export interface BreadcrumbItem { readonly name: string; readonly path: string; }` and `export function buildBreadcrumbJsonLd(items: readonly BreadcrumbItem[], locale: string)` to `apps/web/lib/metadata.ts`. It emits `@context: "https://schema.org"`, `@type: "BreadcrumbList"`, and 1-indexed `itemListElement` entries (`@type: "ListItem"`, `position`, `name`, and absolute `item` URL `${baseUrl}/${locale}` for `""` or `${baseUrl}/${locale}/${cleanPath}`, normalizing any trailing slash on `NEXT_PUBLIC_BASE_URL` and leading slashes on `path`).
   Add plain-text localized labels `common.come-meet-us` (`"Vení a Conocernos"` / `"Come to Meet Us"`) and `common.who-is-jesus` (`"¿Quién es Jesús?"` / `"Who is Jesus?"`) to both `apps/web/public/locales/es-AR.json` and `apps/web/public/locales/en-US.json`, and render `<JsonLd data={buildBreadcrumbJsonLd(...)} />` on all eight nested routes:
   - `/[locale]/community` → Home (`""`) → `common.community` (`"community"`)
   - `/[locale]/come-meet-us` → Home (`""`) → `common.come-meet-us` (`"come-meet-us"`)
   - `/[locale]/who-is-jesus` → Home (`""`) → `common.who-is-jesus` (`"who-is-jesus"`) — convert stub page to `async`, `await params`, call `setRequestLocale(locale)`, and preserve the existing stub markup
   - `/[locale]/blog` → Home (`""`) → `common.blog` (`"blog"`)
   - `/[locale]/blog/[slug]` → Home (`""`) → `common.blog` (`"blog"`) → `post.title` (fallback `post.seoTitle`) (`blog/${post.slug}`)
   - `/[locale]/predicas` → Home (`""`) → `common.sermons` (`"predicas"`)
   - `/[locale]/predicas/[slug]` → Home (`""`) → `common.sermons` (`"predicas"`) → `sermon.title` (fallback `sermon.seoTitle`) (`predicas/${sermon.slug}`)
   - `/[locale]/[topic]` → Home (`""`) → `topicData.name` (`topicData.slug`)

5. **AC5 — Unit tests cover `Event.startDate` (dated + recurring), `buildBreadcrumbJsonLd`, and localized publisher output:**
   Expand `apps/web/lib/metadata.test.ts` and `apps/web/lib/sermonMetadata.test.ts` to cover dated and recurring `Event.startDate` (including `-03:00` offset, same-day before/at/after start time, UTC-midnight boundary, year rollover, 12h/24h time parsing, ES/EN `dayOfWeek` mapping, and unparseable CMS text no-throw), `buildBreadcrumbJsonLd` (2-level and 3-level trails, both locales, path/baseUrl normalization), and localized `publisher.name` + `LOGO.default` in both `buildArticleJsonLd` and `buildSermonJsonLd`. Also add `apps/web/src/components/shared/json-ld/JsonLd.test.tsx` (XSS escaping + zero raw `application/ld+json` scripts outside `JsonLd.tsx` + breadcrumb wiring across all 8 nested routes) and locale key assertions in `apps/web/src/i18n/messages.test.ts`.

6. **AC6 — `docs/architecture/seo-and-metadata.md` accurately documents all active JSON-LD helpers and rendered types:**
   Refresh `docs/architecture/seo-and-metadata.md` (and update shipped-status notes in `docs/product/scope-and-boundaries.md` and `docs/product/ai-era-strategy.md` where `BreadcrumbList` is still listed as deferred/unshipped) so every active helper in `lib/metadata.ts`, `lib/sermonMetadata.ts`, and `<JsonLd />` is accurately documented, `buildArticleJsonLd` is documented as `BlogPosting` (not `Article`), and the shipped JSON-LD types (`Church`, `Event`, `BlogPosting`, `Article` + `AudioObject`, `BreadcrumbList`) move from Roadmap to Working today.

7. **AC7 — Rendered JSON-LD on `come-meet-us`, blog post, and sermon pages parses cleanly with all required schema fields for both locales:**
   Verify in live browser/HTTP checks (staging/preview) on both `es-AR` and `en-US` that every `<script type="application/ld+json">` on `/come-meet-us`, `/blog/[slug]`, `/predicas/[slug]`, and nested index/topic pages parses cleanly via `JSON.parse()` with valid required schema fields (`Church`, `Event` with ISO-8601 `-03:00` `startDate`, `BlogPosting`/`Article` with localized `publisher.name` + `redentor_logo.png`, and `BreadcrumbList` with localized labels and absolute URLs) and zero XSS breakout hazards.

8. **AC8 — Full local verification stack passes:**
   `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` all pass cleanly.

### Out of scope

- Changing visual UI or adding visible breadcrumb navigation bars (structured data `<JsonLd />` only).
- Authoring full page content for `/who-is-jesus` (only wire `async` `params`, `setRequestLocale`, and `<JsonLd />` breadcrumb while preserving the existing placeholder markup).
- Modifying `apps/admin`, `packages/content` schemas, or `apps/web/config/securityHeaders.js`.

## Files to add or change, and tests

### Production files

- **`apps/web/lib/metadata.ts`** (change) — Export `getLocalizedChurchName(locale)`, `BreadcrumbItem`, `BuildEventJsonLdOptions`, and `buildBreadcrumbJsonLd(items, locale)`. Add pure helpers `parseDayOfWeek`, `parseEventTime`, and `computeEventStartDate` to emit ISO-8601 `-03:00` `startDate` and derived `eventSchedule.byDay` in `buildEventJsonLd(eventBanner, locale, options?)` (omitting `eventSchedule` for dated one-off events and failing soft on unparseable CMS text). Update `buildArticleJsonLd()` to use `getLocalizedChurchName(locale)` and `${baseUrl}${LOGO.default}`. Reuse `getLocalizedChurchName(locale)` in `buildOrganizationJsonLd()` and `buildEventJsonLd()`.
- **`apps/web/lib/sermonMetadata.ts`** (change) — Import `getLocalizedChurchName` from `./metadata` and use it for `publisher.name` in `buildSermonJsonLd()` (keeping `${baseUrl}${LOGO.default}` for `publisher.logo.url`).
- **`apps/web/public/locales/es-AR.json`** (change) — Add `common.come-meet-us: "Vení a Conocernos"` and `common.who-is-jesus: "¿Quién es Jesús?"`.
- **`apps/web/public/locales/en-US.json`** (change) — Add `common.come-meet-us: "Come to Meet Us"` and `common.who-is-jesus: "Who is Jesus?"`.
- **`apps/web/src/app/[locale]/blog/[slug]/page.tsx`** (change) — Replace raw `<script type="application/ld+json">` with `<JsonLd data={jsonLd} />` and render `<JsonLd data={breadcrumbJsonLd} />` (Home → Blog → post title).
- **`apps/web/src/app/[locale]/predicas/[slug]/page.tsx`** (change) — Replace raw `<script type="application/ld+json">` with `<JsonLd data={jsonLd} />` and render `<JsonLd data={breadcrumbJsonLd} />` (Home → Sermons → sermon title).
- **`apps/web/src/app/[locale]/community/page.tsx`** (change) — Render `<JsonLd data={buildBreadcrumbJsonLd(...)} />` (Home → Community).
- **`apps/web/src/app/[locale]/come-meet-us/page.tsx`** (change) — Render `<JsonLd data={buildBreadcrumbJsonLd(...)} />` (Home → Come Meet Us) alongside the existing `Event` `<JsonLd />`.
- **`apps/web/src/app/[locale]/who-is-jesus/page.tsx`** (change) — Make page `async`, `await params`, call `setRequestLocale(locale)`, and render `<JsonLd data={buildBreadcrumbJsonLd(...)} />` (Home → Who is Jesus?) while preserving the existing stub element.
- **`apps/web/src/app/[locale]/blog/page.tsx`** (change) — Render `<JsonLd data={buildBreadcrumbJsonLd(...)} />` (Home → Blog).
- **`apps/web/src/app/[locale]/predicas/page.tsx`** (change) — Render `<JsonLd data={buildBreadcrumbJsonLd(...)} />` (Home → Sermons).
- **`apps/web/src/app/[locale]/[topic]/page.tsx`** (change) — Render `<JsonLd data={buildBreadcrumbJsonLd(...)} />` (Home → `topicData.name`).
- **`.changeset/icr-41-harden-json-ld.md`** (add) — `minor` bump for `@idcr/web` (`feat` commit type per `docs/architecture/versioning.md`).

### Tests (and how each fails on the old code)

- **`apps/web/lib/metadata.test.ts`** (change) — Add tests for:
  1. `buildEventJsonLd` dated events (`eventInfo.date` + `time` → ISO-8601 `-03:00` `startDate`, full ISO date handling, unparseable time fallback, `eventSchedule` omitted).
  2. `buildEventJsonLd` recurring events with injected `now` (same weekday before/at/after start time, another weekday, UTC-midnight boundary, month/year rollover, 12h AM/PM time, Spanish & English `dayOfWeek` → derived `eventSchedule.byDay`, unparseable `dayOfWeek`/`time` no-throw without fabricating `Sunday`).
  3. `buildArticleJsonLd` localized `publisher.name` (`es-AR` vs `en-US`) and `publisher.logo.url` equal to `${BASE_URL}/assets/img/redentor_logo.png`.
  4. `buildBreadcrumbJsonLd` 2-level and 3-level trails in both locales, 1-indexed positions, absolute `item` URLs, trailing/leading slash normalization.
  - _Fails on old code:_ Old `buildEventJsonLd` emits no `startDate` and hardcodes `byDay: "https://schema.org/Sunday"`; old `buildArticleJsonLd` hardcodes Spanish `publisher.name` and uses `og_default.jpeg`; old `lib/metadata.ts` does not export `buildBreadcrumbJsonLd` or `getLocalizedChurchName`.
- **`apps/web/lib/sermonMetadata.test.ts`** (change) — Add tests asserting `buildSermonJsonLd` returns `"Iglesia de Cristo Redentor"` for `es-AR` and `"Redentor Church of Christ"` for `en-US`, with `publisher.logo.url` equal to `${BASE_URL}/assets/img/redentor_logo.png` in both locales.
  - _Fails on old code:_ Old `buildSermonJsonLd` hardcodes `publisher.name: "Iglesia de Cristo Redentor"` for `en-US`.
- **`apps/web/src/components/shared/json-ld/JsonLd.test.tsx`** (add) — Verifies:
  1. `<JsonLd />` escapes `<` (`</script>`, `<!--`), U+2028, and U+2029 in rendered script HTML while remaining valid JSON via `JSON.parse()`.
  2. Source-tree invariant across `apps/web/src/`: zero files other than `src/components/shared/json-ld/JsonLd.tsx` contain raw `application/ld+json` script tags.
  3. All 8 nested route files (`community`, `come-meet-us`, `who-is-jesus`, `blog`, `blog/[slug]`, `predicas`, `predicas/[slug]`, `[topic]`) reference `buildBreadcrumbJsonLd` and `<JsonLd`.
  - _Fails on old code:_ Old `blog/[slug]/page.tsx` and `predicas/[slug]/page.tsx` contain raw `application/ld+json` `<script>` tags, and none of the 8 nested route files reference `buildBreadcrumbJsonLd`.
- **`apps/web/src/i18n/messages.test.ts`** (change) — Add test asserting `common.come-meet-us` and `common.who-is-jesus` exist in both `es-AR.json` and `en-US.json` as non-empty plain strings without `<highlight>` tags.
  - _Fails on old code:_ Neither `common.come-meet-us` nor `common.who-is-jesus` exists in `es-AR.json` or `en-US.json`.

## Assumptions

- **Fixed `-03:00` offset (Argentina Standard Time) for `Event.startDate`:** Argentina observes UTC-3 year-round with no DST, so wall-clock conversion shifts UTC epoch by `-3h` and formats offsets as `-03:00` independent of server runtime TZ. Settled by AC1, the owner standing answer for ICR-41, and `apps/web/src/utils/formatDate.test.ts:43`.
- **Omit `eventSchedule` for dated one-off events:** When `eventInfo.date` is populated, the event is a single dated occasion (per `apps/admin/messages/content/site.en-US.json:64-65`: `"Specific date (optional) — Leave blank for a recurring weekly service"`), so `buildEventJsonLd` emits `startDate` and omits the weekly `eventSchedule` (`repeatFrequency: "P1W"`). Recurring events (`eventInfo.date` null/empty) emit both `startDate` (next upcoming matching weekday) and `eventSchedule` with `byDay` derived from `eventInfo.dayOfWeek`. Settled by AC1 and `apps/admin/messages/content/site.en-US.json:64-65`.
- **Same-day cutoff for recurring `Event.startDate`:** When `now` in `-03:00` is on the matching weekday at or before the event's start time (`curSecs <= eventSecs`), `startDate` resolves to today; once strictly past start time (`curSecs > eventSecs`), it advances 7 days to next week's occurrence. Settled by AC1 ("next upcoming matching weekday + time") and Schema.org `Event` semantics.
- **Fail-soft on unparseable CMS `dayOfWeek` or `time`:** Because `event.dayOfWeek` and `event.time` are free-text CMS fields (`packages/content/src/schemas/fixed-types.ts:223-239`), `buildEventJsonLd` never throws in SSR; if `time` is unparseable on a dated or valid-weekday event it falls back to `00:00:00-03:00` (or converts an explicit ISO datetime in `eventInfo.date` to `-03:00`), and if neither a valid `date` nor a recognized `dayOfWeek` exists it omits `startDate` and omits `byDay` rather than fabricating `Sunday`. Settled by `CLAUDE.md:140` (functional-first, no throwing for control flow) and `packages/content/src/schemas/fixed-types.ts:223-239`.
- **Breadcrumb labels for `come-meet-us` and `who-is-jesus`:** Add `common.come-meet-us` (`"Vení a Conocernos"` / `"Come to Meet Us"`, matching `Connect.header-title` stripped of `<highlight>` markup) and `common.who-is-jesus` (`"¿Quién es Jesús?"` / `"Who is Jesus?"`, matching `docs/product/overview.md:65` and `CLAUDE.md:79`) in both `apps/web/public/locales/{es-AR,en-US}.json`. Existing `common.{home,community,blog,sermons}` keys cover the other static labels. Settled by `docs/architecture/seo-and-metadata.md:168` ("JSON-LD must match the visible content"), `apps/web/public/locales/{es-AR,en-US}.json`, and `docs/product/overview.md:65`.
- **Breadcrumb `item` URL on every `ListItem` including the terminal entry:** Every `ListItem` in `BreadcrumbList` carries an absolute `item` URL (`${baseUrl}/${locale}` or `${baseUrl}/${locale}/${cleanPath}`), and detail routes use `post.slug`, `sermon.slug`, and `topicData.slug` with `post.title` / `sermon.title` (falling back to `seoTitle` when blank) and `topicData.name`. Settled by AC4 ("with valid absolute URLs and localized labels") and Schema.org / Google Search Central `BreadcrumbList` guidance.
- **Minimal async upgrade on `who-is-jesus/page.tsx`:** Converting `WhoIsJesusPage` to `async` with `await params` and `setRequestLocale(locale)` while preserving `<div>WhoIsJesusPage</div>` satisfies AC4 and `CLAUDE.md:144` without inventing unauthored page copy. Settled by AC4 and `apps/web/src/app/[locale]/who-is-jesus/page.tsx`.
- **Include a `@idcr/web` `minor` changeset file:** `commitType` is `feat` and `@idcr/web` changes, so `.changeset/icr-41-harden-json-ld.md` records a `minor` bump for `@idcr/web`. Settled by `docs/architecture/versioning.md:53-77`.
- **No committed Playwright e2e spec file:** Live browser/HTTP verification for AC7 runs against the PR's Vercel preview (`qa.env.preview`) and staging (`qa.env.staging`) rather than a committed `apps/web/e2e/` spec. Settled by `CLAUDE.md:28,163` and `yoke.config.json:405`.

## Documents to update

- **`docs/architecture/seo-and-metadata.md`** — Update `lib/metadata.ts` documentation (all exported functions including `getLocalizedChurchName`, `buildOrganizationJsonLd`, `buildEventJsonLd` with `-03:00` `startDate` + `byDay`, `buildArticleJsonLd` as `BlogPosting` with localized publisher + `LOGO.default`, and `buildBreadcrumbJsonLd`), add `lib/sermonMetadata.ts` (`buildSermonMetadata`, `buildSermonJsonLd`, `formatIsoDuration`), document `<JsonLd />` XSS-safe rendering, correct the stale `buildPageMetadata` fallback note, and move `Church`/`Event`/`BlogPosting`/`Article`+`AudioObject`/`BreadcrumbList` from Roadmap to Working today.
- **`docs/product/scope-and-boundaries.md`** (line 75) — Remove `BreadcrumbList` JSON-LD from the DEFERRED list (noting the full JSON-LD set is now shipped, matching the IN-scope SEO bullet).
- **`docs/product/ai-era-strategy.md`** (lines 30 & 39) — Mark `BreadcrumbList` JSON-LD as ✅ shipped alongside `Organization`, `Event`, `BlogPosting`, and `Article` + `AudioObject`.

## Production steps

### At release time

None.

### Not at release time

None.
