# SEO & Metadata

> **Monorepo note:** the site lives under **`apps/web/`**. App paths in this doc (`src/…`, `lib/…`, `public/…`, `config/…`, `next.config.ts`, `tsconfig.json`, …) live under `apps/web/`; only `.claude/`, `docs/`, and `tasks/` stay at the repo root. Run commands at the root (Turbo proxies them) or scope to the site with `pnpm --filter @idcr/web <task>` / `pnpm -C apps/web <cmd>`.

> **Purpose:** How per-page metadata is built — `lib/metadata.ts`, the MongoDB `seo_entries` collection (`getSeo`), OpenGraph/Twitter cards, the default OG image, locale alternates (hreflang), dynamic `sitemap.xml`, and the JSON-LD structured-data story (current + roadmap). This matters as much for AI assistants as for classic search; see also `docs/product/ai-era-strategy.md`.
> **Last reviewed:** 2026-12-24

## Where metadata comes from

Two sources feed page metadata:

1. **A MongoDB `seo_entries` document** (authored in `apps/admin`, defined in `@idcr/content`) for content pages — fetched by `lib/content/getSeo.ts` and consumed by `buildPageMetadata`.
2. **The `posts` / `sermons` document fields** for articles and sermons — `seoTitle`, `seoDescription`, `keywords`, `featuredImage`, `author`/`preacher`, `publishedDate`/`sermonDate` — consumed by `buildArticleMetadata` (`lib/metadata.ts`) and `buildSermonMetadata` (`lib/sermonMetadata.ts`).

Both produce a Next.js `Metadata` object that a page's `generateMetadata` returns, alongside JSON-LD structured data rendered through `<JsonLd />`.

## `lib/metadata.ts`

The module exports the shared page/article metadata builders and JSON-LD builders:

### `buildPageMetadata({ machineName, locale, path })` — content pages

- Calls `shouldUseDraftMode()` then `getSeo(machineName, locale, isEnabled)` to fetch the `Seo` entry for the page's machine name.
- Reads the UI `site-name` via `getTranslations("Metadata")`.
- Computes `pageUrl = ${NEXT_PUBLIC_BASE_URL}/${locale}${path ? "/"+path : ""}`.
- Falls back safely when no `Seo` entry exists (`title` → `site-name`, `description` → `""`, `keywords` → `[]`, `images` → `[DEFAULT_OG_IMAGE]`).
- Returns `Metadata` with: `title`, `description`, `keywords`; an `openGraph` block (`title`, `description`, `images`, `url`, `siteName`, `type: "website"`, `locale` as `es_AR`/`en_US`); a `twitter` block (`card: "summary_large_image"`, title/description/images); and `alternates` (`canonical: pageUrl`, `languages: buildLocaleAlternates(path)`).

### `buildArticleMetadata({ post, locale, path })` — blog posts

- Synchronous (the post is already fetched by the page).
- Uses `post.seoTitle` / `post.seoDescription` / `post.keywords` and the `featuredImage` as the OG/Twitter image (falling back to `DEFAULT_OG_IMAGE` on incomplete drafts).
- OpenGraph `type: "article"` with `publishedTime`, `modifiedTime` (`post.sys.publishedAt`), `authors: [post.author.name]` (when `post.author` is present), and `tags`.
- Same `alternates` (canonical + hreflang via `buildLocaleAlternates`).

### `getLocalizedChurchName(locale)` — shared localized church name

- Pure helper returning `"Redentor Church of Christ"` for `"en-US"` and `"Iglesia de Cristo Redentor"` otherwise (`es-AR`).
- Reused across `buildOrganizationJsonLd`, `buildEventJsonLd`, `buildArticleJsonLd`, and `buildSermonJsonLd` so every JSON-LD publisher/organizer matches the active locale.

### `buildOrganizationJsonLd(locale)` — site-wide `Church` JSON-LD

- Emitted site-wide in `src/app/[locale]/layout.tsx` via `<JsonLd />`.
- Returns a `schema.org` `Church` object (`@id: "${baseUrl}/#church"`, localized `name`, `url`, `logo: "${baseUrl}${LOGO.default}"`, `image: "${baseUrl}/assets/img/og_default.jpeg"`, `email`, `PostalAddress`, `GeoCoordinates`, and `sameAs`).

### `buildEventJsonLd(eventBanner, locale, options?)` — `Event` JSON-LD

- Rendered on `/[locale]/come-meet-us` via `<JsonLd />`.
- Accepts an optional `options?: BuildEventJsonLdOptions` (`{ readonly now?: Date }`) for deterministic testing without mutating global clocks.
- Emits a valid ISO-8601 `startDate` in Argentina Standard Time (`-03:00`, fixed UTC-3, no DST), independent of host timezone:
  - **Dated one-off events (`eventInfo.date` non-empty):** validates calendar date `YYYY-MM-DD`, combines with parsed 12h/24h `eventInfo.time` (or converts a full ISO-8601 datetime in `eventInfo.date` to `-03:00`, falling back to `00:00:00-03:00`), and **omits** `eventSchedule`.
  - **Recurring weekly events (`eventInfo.date` null/empty):** maps `eventInfo.dayOfWeek` across Spanish/English names, plurals, abbreviations, and phrases (diacritic-insensitive) to a weekday and Schema.org URI (`https://schema.org/Sunday` … `Saturday`), computes the next upcoming occurrence in `-03:00` (advancing 7 days once strictly past start time on the same weekday), and emits `eventSchedule` with `repeatFrequency: "P1W"`, `startTime`, and the derived `byDay`.
  - **Fail-soft:** unparseable CMS `date`, `dayOfWeek`, or `time` never throw in SSR and never fabricate `Sunday` or an invalid date (`startDate` and/or `byDay` are omitted instead).

### `buildArticleJsonLd(post, locale)` — `BlogPosting` JSON-LD

- Rendered on `/[locale]/blog/[slug]` via `<JsonLd />`.
- Returns a `schema.org` `BlogPosting` object: `headline`, `description`, `image` (falling back to `DEFAULT_OG_IMAGE`), `datePublished`, `dateModified`, optional `author` (`Person`), `publisher` (`Organization` with localized `name` via `getLocalizedChurchName(locale)` and `logo.url` set to `${baseUrl}${LOGO.default}`, i.e. `/assets/img/redentor_logo.png`), `mainEntityOfPage`, `keywords`, and `inLanguage`.

### `buildBreadcrumbJsonLd(items, locale)` — `BreadcrumbList` JSON-LD

- Accepts `items: readonly BreadcrumbItem[]` (`{ readonly name: string; readonly path: string }`) and `locale`.
- Emits `@type: "BreadcrumbList"` with 1-indexed `ListItem` entries and normalized absolute `item` URLs (`${baseUrl}/${locale}` for `""` or `${baseUrl}/${locale}/${cleanPath}`, stripping trailing slashes on `NEXT_PUBLIC_BASE_URL` and leading slashes on `path`).
- Rendered via `<JsonLd />` on all 7 active nested routes: `community`, `come-meet-us`, `blog`, `blog/[slug]`, `predicas`, `predicas/[slug]`, and `[topic]` (`who-is-jesus` intentionally returns HTTP `404` via `notFound()` until `ICR-24` lands).

## `lib/sermonMetadata.ts`

- **`formatIsoDuration(seconds)`** — converts seconds into an ISO-8601 duration string (e.g. `2730` → `"PT45M30S"`, `3661` → `"PT1H1M1S"`).
- **`buildSermonMetadata({ sermon, locale, path })`** — synchronous Next.js `Metadata` builder for `/[locale]/predicas/[slug]`: OpenGraph `type: "article"`, `publishedTime`/`modifiedTime`, optional `authors` and `openGraph.audio`, Twitter `summary_large_image` card (falling back to `DEFAULT_OG_IMAGE`), and canonical + hreflang alternates.
- **`buildSermonJsonLd(sermon, locale)`** — rendered on `/[locale]/predicas/[slug]` via `<JsonLd />`. Emits a `schema.org` `Article` with nested `AudioObject` (`contentUrl`, `encodingFormat`, optional `duration`), `associatedMedia`, scripture `citation` entries, localized `publisher.name` via `getLocalizedChurchName(locale)`, and `publisher.logo.url` set to `${baseUrl}${LOGO.default}`.

## XSS-safe JSON-LD rendering (`<JsonLd />`)

`src/components/shared/json-ld/JsonLd.tsx` is the single component allowed to emit `<script type="application/ld+json">` tags in `apps/web/src/`. Because JSON-LD payloads carry CMS-authored strings (titles, event notes, topic names), `<JsonLd />` escapes `<` (`\u003c`, blocking `</script>` and `<!--` breakout) as well as U+2028 (`\u2028`) and U+2029 (`\u2029`) before injecting into `dangerouslySetInnerHTML`, while keeping the output valid for `JSON.parse()`. `src/components/shared/json-ld/JsonLd.test.tsx` enforces both the escaping behavior and the zero-raw-script invariant across `apps/web/src/`.

## The OG image

`lib/metadata.ts` defines a default:

```ts
export const DEFAULT_OG_IMAGE = {
  url: "/assets/img/og_default.jpeg",
  width: 1200,
  height: 630,
  alt: "Iglesia de Cristo Redentor",
};
```

The filename uses an underscore (`og_default.jpeg`) to match the asset on disk — `DEFAULT_OG_IMAGE` is the single source of truth for it, so reference the constant rather than hard-coding the path to avoid the recurring `og-default.jpeg` (hyphen) 404.

`buildOgImage(seoContent)` returns the `Seo` entry's `image` (with its width/height/title, defaulting to 1200×630) when present, otherwise the default. Blog posts always use their `featuredImage` at 1200×630. **1200×630 is the canonical OG size** — author images to that aspect ratio. Editorial guidance for this lives in `docs/product/editorial-and-content-rules.md`.

## The `seo_entries` collection (`SeoView`)

Fetched by `lib/content/getSeo.ts`; stored in `website*.seo_entries` (`@idcr/content` `COLLECTIONS.seoEntries`):

| Field         | Type                            | Use                                                                                                                    |
| ------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `title`       | string                          | `<title>` + OG/Twitter title                                                                                           |
| `description` | string                          | meta description + OG/Twitter description                                                                              |
| `keywords`    | string[]                        | `keywords` meta                                                                                                        |
| `image`       | `{ url, title, width, height }` | OG/Twitter image (falls back to default)                                                                               |
| `siteName`    | string                          | available on the entry (note: OG `siteName` currently comes from the `Metadata.site-name` translation, not this field) |
| `type`        | string                          | content-type hint on the entry                                                                                         |

`Seo` entries are matched by `machineName` and are **per-locale**, so each page gets locale-correct title/description. If a page has no matching `Seo` entry, `buildPageMetadata` falls back safely to `Metadata.site-name`, empty description/keywords, and `DEFAULT_OG_IMAGE` — still, every content page should have a tailored `Seo` entry authored in `apps/admin`.

## Locale alternates (hreflang)

`buildLocaleAlternates(path)` (in `src/i18n/config.ts`) builds `{ "es-AR": "<base>/es-AR/<path>", "en-US": "<base>/en-US/<path>" }`, attached as `alternates.languages`, with `alternates.canonical` set to the current locale's URL. This gives crawlers the correct es-AR ⇄ en-US relationship. The OG `locale` is the dash-to-underscore form (`es-AR` → `es_AR`). See [`i18n.md`](./i18n.md).

## Current state vs. roadmap

**Working today:**

- Per-page title/description/keywords from `seo_entries` (pages) or `posts`/`sermons` fields (articles & sermons).
- OG + Twitter `summary_large_image` cards with a sensible default image.
- Canonical URLs and es-AR/en-US hreflang alternates on every page.
- Full JSON-LD structured data set, all rendered via XSS-safe `<JsonLd />`:
  - `Church` site-wide (`buildOrganizationJsonLd` in `[locale]/layout.tsx`).
  - `Event` with ISO-8601 `-03:00` `startDate` and derived `eventSchedule.byDay` (`buildEventJsonLd` in `[locale]/come-meet-us/page.tsx`).
  - `BlogPosting` with localized publisher and `LOGO.default` (`buildArticleJsonLd` in `[locale]/blog/[slug]/page.tsx`).
  - `Article` + `AudioObject` with localized publisher and `LOGO.default` (`buildSermonJsonLd` in `[locale]/predicas/[slug]/page.tsx`).
  - `BreadcrumbList` with localized labels and absolute URLs (`buildBreadcrumbJsonLd` across all 7 active nested routes; `who-is-jesus` returns 404 until `ICR-24`).
- `sitemap.xml` + `robots.txt` with per-locale URLs (`src/app/sitemap.ts`, `src/app/robots.ts`) — see below.
- PWA baseline (`src/app/manifest.ts`, branded PNG icons in `public/assets/img/`, and `viewport.themeColor` / `metadata.appleWebApp` / `apple-touch-icon` in `src/app/[locale]/layout.tsx`) — see below.

**Roadmap (see `docs/product/ai-era-strategy.md`, prioritized):**

1. **Real per-page OG images** instead of the single default, for richer link/AI cards.
2. **`llms.txt`** describing the church, beliefs, service info, and contact for AI assistants.
3. **Consistent NAP / local discovery** (name, address, phone) tied to a Google Business listing.

## `sitemap.xml` — dynamic rendering + tag-cached MongoDB reads

`src/app/sitemap.ts` emits the 5 active static pages (`""`, `blog`, `predicas`, `community`,
`come-meet-us`; `who-is-jesus` is omitted until `ICR-24` lands) on the default locale (each with
hreflang alternates), every published blog post on the default locale, and every published sermon
**once per locale**.

It exports **`export const dynamic = "force-dynamic"`** so the sitemap renders on demand at runtime
rather than baking at build time:

- Keeps `pnpm --filter @idcr/web build` completely independent of MongoDB credentials in CI while
  ensuring newly published posts and sermons enter `/sitemap.xml` immediately without needing a
  redeploy.
- Both slug getters (`getAllBlogPostSlugs` and `getAllSermonSlugs` in `@lib/content/*`) wrap their
  MongoDB reads in `createCachedReader()` (`unstable_cache` tagged `"site-content"`), so runtime
  requests stay cached and are immediately expired (`revalidateSiteContent()` with `{ expire: 0 }`)
  whenever an editor publishes in `apps/admin`.

### A failed read must throw, not return empty

Both sitemap slug getters acquire MongoDB through `requireContentDb()` and **throw on database
errors** rather than returning `[]`, distinguishing _"we could not read MongoDB"_ from _"there are
zero published entries"_:

| Getter                | On MongoDB error | Why                                                                  |
| --------------------- | ---------------- | -------------------------------------------------------------------- |
| `getAllBlogPostSlugs` | throws           | sitemap-only; an empty result would drop every post from the sitemap |
| `getAllSermonSlugs`   | throws           | sitemap-only; same                                                   |
| `getAllSermons`       | degrades safely  | renders the public `/predicas` page — must not 500 on a blip         |

An empty result on a healthy query against an empty collection is a legitimately empty archive and
does not throw.

### `lastModified`

Only database-backed entries carry `lastModified` (from `updatedAt`). The 5 active static pages
deliberately omit it: they are hard-coded routes with no content timestamp, and emitting a synthetic
`new Date()` on every render would signal false freshness to crawlers and devalue the real
timestamps.

### Guarding it

`apps/web/src/app/sitemap.test.ts` asserts the `dynamic = "force-dynamic"` export, that a failed
getter propagates rather than yielding a partial sitemap, and that static entries carry no
`lastModified` — all three are silent at runtime and surface only as slow SEO decay.

## Web app manifest & PWA baseline (ICR-22)

- **`src/app/manifest.ts`** exports a Next.js `MetadataRoute.Manifest` served at
  `/manifest.webmanifest` (fixed default `es-AR` strings because it sits above `[locale]` and
  browsers fetch it without locale context): `name: "Iglesia de Cristo Redentor"`,
  `short_name: "IDC Redentor"`, `start_url: "/"`, `display: "standalone"`,
  `background_color: "#f9fafb"`, `theme_color: "#0059b3"`, and four PNG icon entries (separate
  `any` and `maskable` entries at `192x192` and `512x512`). Next.js automatically emits
  `<link rel="manifest" href="/manifest.webmanifest">` in `<head>`.
- **Branded icon set (`public/assets/img/`)**: `icon-192.png`, `icon-512.png`,
  `icon-192-maskable.png`, `icon-512-maskable.png`, and `apple-touch-icon.png` (180×180), matching
  the light-background icon set used by `apps/admin`. `src/proxy.ts` bypasses `.webmanifest` and
  `.png` via `isSafeAssetPath()` so neither the manifest nor icons are locale-redirected.
- **Viewport & Apple web app metadata (`src/app/[locale]/layout.tsx`)**: exports
  `viewport: Viewport` with `width: "device-width"`, `initialScale: 1`, and media-aware
  `themeColor` (`#0059b3` light / `#0f172a` dark — kept out of `metadata` to avoid Next.js
  deprecation warnings), alongside `metadata.appleWebApp`, `metadata.icons.apple`, and explicit
  `metadata.other["apple-mobile-web-app-capable"]: "yes"` (Next.js 16.2.11 renders only
  `mobile-web-app-capable` from `appleWebApp.capable`).
- **Scope boundary**: service worker / offline caching remains deferred so revalidation via
  `revalidateTag("site-content")` and the CSP `worker-src` surface stay untouched.
- **Tests**: `src/app/manifest.test.ts`, `src/proxy.test.ts`, and
  `src/app/[locale]/layout.metadata.test.ts` verify manifest fields, PNG signatures/IHDR
  dimensions, proxy bypasses, and viewport/iOS metadata.

## Pitfalls

- **Don't hard-code URLs** — always derive from `NEXT_PUBLIC_BASE_URL` + locale + path so previews and production stay correct.
- **Keep `title` ≤ ~60 chars and `description` ≤ ~155 chars** when authoring `Seo` entries (editorial rule).
- **Author a tailored `Seo` entry for every content page** — `buildPageMetadata` degrades safely to `Metadata.site-name` + `DEFAULT_OG_IMAGE` when missing, but blank descriptions hurt search previews.
- **Always render JSON-LD via `<JsonLd />`** — never inject raw `<script type="application/ld+json" dangerouslySetInnerHTML=... />` tags, which miss `<` / U+2028 / U+2029 escaping.
- **JSON-LD must match the visible content** — stale or inflated structured data hurts trust and discovery.
