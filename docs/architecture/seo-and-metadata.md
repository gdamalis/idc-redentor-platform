# SEO & Metadata

> **Monorepo note:** the site lives under **`apps/web/`**. App paths in this doc (`src/…`, `lib/…`, `public/…`, `config/…`, `next.config.ts`, `tsconfig.json`, …) live under `apps/web/`; only `.claude/`, `docs/`, and `tasks/` stay at the repo root. Run commands at the root (Turbo proxies them) or scope to the site with `pnpm --filter @idcr/web <task>` / `pnpm -C apps/web <cmd>`.

> **Purpose:** How per-page metadata is built — `lib/metadata.ts`, the MongoDB `seo_entries` collection (`getSeo`), OpenGraph/Twitter cards, the default OG image, locale alternates (hreflang), dynamic `sitemap.xml`, and the JSON-LD structured-data story (current + roadmap). This matters as much for AI assistants as for classic search; see also `docs/product/ai-era-strategy.md`.
> **Last reviewed:** 2026-12-09

## Where metadata comes from

Two sources feed page metadata:

1. **A MongoDB `seo_entries` document** (authored in `apps/admin`, defined in `@idcr/content`) for content pages — fetched by `lib/content/getSeo.ts` and consumed by `buildPageMetadata`.
2. **The `posts` / `sermons` document fields** for articles and sermons — `seoTitle`, `seoDescription`, `keywords`, `featuredImage`, `author`/`preacher`, `publishedDate`/`sermonDate` — consumed by `buildArticleMetadata` (`lib/metadata.ts`) and `buildSermonMetadata` (`lib/sermonMetadata.ts`).

Both produce a Next.js `Metadata` object that a page's `generateMetadata` returns, plus (for articles) a JSON-LD object.

## `lib/metadata.ts`

The module exports three functions:

### `buildPageMetadata({ machineName, locale, path })` — content pages

- Calls `shouldUseDraftMode()` then `getSeo(machineName, locale, isEnabled)` to fetch the `Seo` entry for the page's machine name.
- Reads the UI `site-name` via `getTranslations("Metadata")`.
- Computes `pageUrl = ${NEXT_PUBLIC_BASE_URL}/${locale}${path ? "/"+path : ""}`.
- Returns `Metadata` with: `title`, `description`, `keywords`; an `openGraph` block (`title`, `description`, `images`, `url`, `siteName`, `type: "website"`, `locale` as `es_AR`/`en_US`); a `twitter` block (`card: "summary_large_image"`, title/description/images); and `alternates` (`canonical: pageUrl`, `languages: buildLocaleAlternates(path)`).

### `buildArticleMetadata({ post, locale, path })` — blog posts

- Synchronous (the post is already fetched by the page).
- Uses `post.seoTitle` / `post.seoDescription` / `post.keywords` and the `featuredImage` as the OG/Twitter image.
- OpenGraph `type: "article"` with `publishedTime`, `modifiedTime` (`post.sys.publishedAt`), `authors: [post.author.name]`, and `tags`.
- Same `alternates` (canonical + hreflang via `buildLocaleAlternates`).

### `buildArticleJsonLd(post, locale)` — structured data for articles

- Returns a `schema.org` `Article` object: `headline`, `description`, `image`, `datePublished`, `dateModified`, `author` (`Person`), `publisher` (`Organization` = "Iglesia de Cristo Redentor", with the default OG image as logo), `mainEntityOfPage`, `keywords`, `inLanguage`. Render it in a `<script type="application/ld+json">` on the article page.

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

`Seo` entries are matched by `machineName` and are **per-locale**, so each page gets locale-correct title/description. A page without an `Seo` entry will fail in `buildPageMetadata` (it dereferences `seoContent.title`) — every content page must have one.

## Locale alternates (hreflang)

`buildLocaleAlternates(path)` (in `src/i18n/config.ts`) builds `{ "es-AR": "<base>/es-AR/<path>", "en-US": "<base>/en-US/<path>" }`, attached as `alternates.languages`, with `alternates.canonical` set to the current locale's URL. This gives crawlers the correct es-AR ⇄ en-US relationship. The OG `locale` is the dash-to-underscore form (`es-AR` → `es_AR`). See [`i18n.md`](./i18n.md).

## Current state vs. roadmap

**Working today:**

- Per-page title/description/keywords from `seo_entries` (pages) or `posts`/`sermons` fields (articles & sermons).
- OG + Twitter `summary_large_image` cards with a sensible default image.
- Canonical URLs and es-AR/en-US hreflang alternates on every page.
- `Article` JSON-LD available for blog posts via `buildArticleJsonLd`.
- `sitemap.xml` + `robots.txt` with per-locale URLs (`src/app/sitemap.ts`, `src/app/robots.ts`) — see below.
- PWA baseline (`src/app/manifest.ts`, branded PNG icons in `public/assets/img/`, and `viewport.themeColor` / `metadata.appleWebApp` / `apple-touch-icon` in `src/app/[locale]/layout.tsx`) — see below.

**Roadmap (see `docs/product/ai-era-strategy.md`, prioritized):**

1. **More structured data.** `Organization`/`Church` (name, address, geo from `LocationComponent`, service times from `Event`), `Event` for services and conferences, `BlogPosting`, and `BreadcrumbList`. The `Article` JSON-LD is the template to follow.
2. **Real per-page OG images** instead of the single default, for richer link/AI cards.
3. **`llms.txt`** describing the church, beliefs, service info, and contact for AI assistants.
4. **Consistent NAP / local discovery** (name, address, phone) tied to a Google Business listing.

## `sitemap.xml` — dynamic rendering + tag-cached MongoDB reads

`src/app/sitemap.ts` emits the six static pages on the default locale (each with hreflang
alternates), every published blog post on the default locale, and every published sermon **once per
locale**.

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

Only database-backed entries carry `lastModified` (from `updatedAt`). The six static pages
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
- **Every page needs an `Seo` entry**; a missing one throws in `buildPageMetadata`.
- **JSON-LD must match the visible content** — stale or inflated structured data hurts trust and discovery.
