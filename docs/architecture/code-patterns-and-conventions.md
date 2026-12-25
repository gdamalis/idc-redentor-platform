# Code Patterns & Conventions (observed)

> **Monorepo note:** the site lives under **`apps/web/`**. All source paths in this doc
> (`src/…`, `lib/content/…`) are under `apps/web/` unless stated otherwise. In the monorepo
> migration `cn()`, the `LOGO` path constants, and the design tokens moved to the shared
> **`packages/ui`** package (`@idcr/ui`); `src/utils/cn.ts` no longer exists. Content schemas,
> collection names, TipTap specs, and signed preview helpers live in **`packages/content`**
> (`@idcr/content`). See `docs/architecture/monorepo-packages.md`.

> **Purpose:** A code-reviewer's read of _how this codebase is actually written_ — the strategy, the recurring patterns, the naming/styling idioms, and the places where the code disagrees with itself. This is an **observed** analysis (read from the source, not from the style guide), produced as input for deciding **which patterns to promote into harness memory / `CLAUDE.md`** and which to clean up first. It complements `architecture.md` (the _what_ and _where_) and `contributing.md` (the _rules_); this doc is the _how_.
> **Last reviewed:** 2026-06-22 (original analysis) · **Validated:** 2026-12-25 (post-`ICR-207`, post-`ICR-37`, post-`P-ICR-10`)
> **Scope read:** every file under `src/app/**`, `src/components/**`, `src/service/**`, `src/utils/**`, `src/types/**`, `src/templates/**`, `src/i18n/**`, and `lib/content/**`.

> **⚠️ Snapshot + validation layer — read this first.** The body (§1–§11 + Appendix) is the
> **original 2026-06-22 code-review**, preserved verbatim because its section numbering is cited by
> **Epic ICR-9** ("Code quality, reliability & DX"; tracked under Linear project `P-ICR-10` since the 2026-11-14 move off Jira) and its children **ICR-30 → ICR-38**. This
> doc is the _origin analysis_ of that whole ticket cluster; it was authored into a session but
> **never committed to `docs/` until now**. The **[Validation status](#validation-status--ticket-map-2026-12-25)**
> section below (2026-12-25) records what changed since — **most original 🔴 findings are already resolved
> and must not be re-fixed.** Where a section's conclusion changed, an inline
> `> **Status 2026-12-25:**` (or ticket-dated) note flags it.

---

## Validation status & ticket map (2026-12-25)

Re-verified against `main` after the **monorepo migration** (site moved to `apps/web/`), the
**MongoDB + Vercel Blob + Ministry Admin** content-platform migration (`ICR-207`), the design-system
convergence (`P-ICR-6` / `ICR-37` / `ICR-244`), and the `P-ICR-10` code-quality pass. This doc is
the origin analysis of **Epic ICR-9** (`P-ICR-10`) and its children **ICR-30 → ICR-38**; most
original 🔴 findings are now **done**, the §10 baseline is **encoded in `CLAUDE.md` (`ICR-38`)**, and
only a small set of live observations and genuinely open tickets remain.

### ✅ Resolved since 2026-06-22 — do NOT re-fix

| Original finding                                                                              | Current reality                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Landed by                                                          |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| §6.4 "no structured logger / Sentry"                                                          | `@sentry/nextjs` fully wired — `instrumentation.ts`, `instrumentation-client.ts`, `sentry.{server,edge}.config.ts`, `captureException` in `global-error.tsx` + `database.service.ts`                                                                                                                                                                                                                                                                                                                                                                                     | ICR-117                                                            |
| §5.5 "no `error.tsx`", "`notFound()` used in exactly one place", soft-404s, no `loading.tsx`  | `app/global-error.tsx`, `app/[locale]/error.tsx`, and `app/[locale]/loading.tsx` exist; `notFound()` guards all dynamic and unbuilt routes (`[locale]/blog/[slug]/page.tsx`, `[locale]/predicas/[slug]/page.tsx`, `[locale]/[topic]/page.tsx`, `[locale]/who-is-jesus/page.tsx`, both render and `generateMetadata`) PLUS a pre-Suspense route-existence guard in `[locale]/layout.tsx` (`src/lib/route-not-found.ts`, fed by `x-idcr-pathname` from `src/proxy.ts`) so Next.js 16 aborts the SSR shell with HTTP `404` before `[locale]/loading.tsx` commits HTTP `200` | ICR-111 / ICR-117 / ICR-32                                         |
| §2.3 `component-resolver` `switch(__typename)` + eslint-disabled `any`                        | **Deleted entirely** — `ComponentCta` is now rendered directly by pages; the resolver indirection is gone (superseded pending the future Landing Page model, `ICR-20`)                                                                                                                                                                                                                                                                                                                                                                                                   | removed                                                            |
| §7 / §5.4 "Zod installed but used in zero files" + unescaped email templates                  | **Resolved across all public boundaries** — Zod `safeParse` schemas guard `/api/subscribe`, `contactFormAction.ts` (`contactFormSchema.ts`), `/api/likes` (`schema.ts` reusing `@idcr/content` `slugSchema`), `packages/content`, and `service/broadcast/types.ts`; `template-engine.ts` HTML-escapes plain-text placeholders by default in a single `$`-safe pass (`src/utils/escapeHtml.ts`)                                                                                                                                                                           | ICR-33 (subscribe/content)                                         |
| §8.3 "`satisfies` appears in zero files"                                                      | Now in 7 files (`as const satisfies Record<…>`), mostly in `/predica` + i18n message-key modules                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | (new code)                                                         |
| §6.3 `connect()` pings `admin` on every call                                                  | Per-call `admin` ping removed; relies on the driver's connect de-dup (+ `Sentry.captureException` on failure)                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ICR-113                                                            |
| §11.9 `next/router` import + dead `FormatDate.tsx`                                            | Both removed — no `next/router` import anywhere; only the `formatDate.ts` util remains                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | removed                                                            |
| §7 / §11.9 `SubscribeForm` dead code (two near-duplicate forms)                               | `SubscribeForm` removed; newsletter UI consolidated to a single `SubscribeBanner`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | ICR-106 / ICR-112                                                  |
| §6.1 `getPage` unguarded `items[0]`                                                           | `getPage` getter removed; `getContentCollection` hardened to `items?.[0]`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | removed / hardened                                                 |
| §3.1, §6.3, §7, §11.8, §11.9 Dead files, unused form deps & duplicate `apps/web` locale lists | Deleted `src/utils/classNames.ts`, `KeywordTags.tsx` (and its barrel export), and `src/constants.ts`; removed unused `react-hook-form` and `@hookform/resolvers` from `apps/web/package.json`; derived `i18n/routing.ts`, `i18n/config.ts`, and `service/broadcast/types.ts` locales from `@idcr/content` (`LOCALES` / `DEFAULT_LOCALE`) with `"sideEffects": false` on `@idcr/content` and `optimizePackageImports` in `apps/web/next.config.ts`                                                                                                                        | ICR-30                                                             |
| §8.4 Default-exported components, inconsistent barrels & cross-folder relative imports        | All components under `apps/web/src/components/` use named exports (`BlogPostDetails`, `SermonDetails`, `InfoCommunity`, `LanguageSwitcher`, `SocialLinks`, `BibleVerse` converted); all 28 folders under `apps/web/src/components/{ui,shared,features}/` expose explicit named `index.ts` barrels (added `consent-banner` & `language-switcher`, replaced `export *` and `export { default as ... }`); zero cross-folder `../` imports in component files; enforced by `apps/web/src/component-conventions.test.ts`                                                      | `ICR-23`                                                           |
| §3, §9, §11.1 shadcn ↔ hand-rolled UI seam & design system convergence                        | Shared primitives converged in `@idcr/ui` (folder+barrel, semantic tokens, `cn()`, `interface` props, dark mode, pointer-aware hit targets, `/design-system` catalog, `pnpm verify:design-system`); retired `@headlessui/react`, `@heroicons/react`, `sonner`, and orphaned `@radix-ui/react-slot` (`buildOgImage` `\|\|` remains a minor quirk)                                                                                                                                                                                                                         | `ICR-240` / `ICR-241` / `ICR-37` / `ICR-244` / `ICR-247`–`ICR-251` |
| §11.10 Hardcoded `"website"` DB name & scattered collection/cache constants                   | Replaced hardcoded `"website"` with `getWebsiteDb(client)` in `apps/web/src/service/database.service.ts` (resolves DB from URI); `COLLECTIONS` and `SITE_CONTENT_CACHE_TAG` centralized in `@idcr/content`                                                                                                                                                                                                                                                                                                                                                               | `ICR-153`                                                          |
| §6.3 Uncapped MongoDB connection pool                                                         | `maxPoolSize` capped in `MONGODB_OPTIONS` (`apps/web/src/service/database.service.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `ICR-157`                                                          |
| §5.4 Untyped `/api/subscribe` JSON response                                                   | Shared type-only `SubscribeResponseBody` union in `apps/web/src/service/subscribe.types.ts`, enforced in route and client service with `apps/web/src/service/subscribe.types.test-d.ts`                                                                                                                                                                                                                                                                                                                                                                                  | `ICR-152`                                                          |
| §4 Suspected `ShareButton` `useSyncExternalStore` React #418 hydration mismatch               | Proven hydration-safe (`renderToString` → `hydrateRoot` tests in `ShareButton.test.tsx` + 16-load staging matrix); runtime-zone `#418`s fixed separately                                                                                                                                                                                                                                                                                                                                                                                                                 | `ICR-99` / `ICR-103`                                               |
| §3.5 Framer Motion bundle isolation                                                           | Framer Motion routed exclusively through `@src/components/ui/motion` (`LazyMotion` + `m`, ESLint-enforced)                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `ICR-27`                                                           |
| Repo-wide formatting consistency                                                              | Repo-wide Prettier formatting and local `pnpm format:check` gate landed across the monorepo                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `ICR-134`                                                          |
| §10 Convention baseline not yet encoded in `CLAUDE.md`                                        | All remaining §10 conventions encoded in `CLAUDE.md` (`## Code Conventions` and `### Content & data paths`)                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `ICR-38`                                                           |

### 🟡 Remaining live observations & open tickets

#### Remaining live observations (no active cleanup ticket)

| Observation (doc §)                                                                                                                                                      | Current reality                                                                                                                                                                                                 | Status                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Pages/layout still fetch CMS getters **sequentially** (home = 4 calls, locale layout = 3 calls) (§5.6, §11.3)                                                            | Holds — pages and layout still await getters sequentially                                                                                                                                                       | No active ticket (`ICR-31` / `ICR-42` canceled) |
| Service error-handling split between `like.service.ts` and `contact.service.ts` (§6.3, §6.4, §11.5)                                                                      | `like.service.ts` returns a discriminated-union `LikesOutcome` (the codified convention); `contact.service.ts` still throws                                                                                     | No active ticket                                |
| Route handlers across **6** live routes in `apps/web/src/app/api/` (`cron/likes-retention`, `likes`, `preview`, `preview/exit`, `revalidate`, `subscribe`) (§5.4, §11.6) | `/api/subscribe` response is compiler-typed (`ICR-152`) and `/api/likes` is Zod-validated (`ICR-33`), but handlers still mix `NextRequest`/`Request`, `NextResponse.json`/`Response`, and `try/catch` skeletons | No active ticket                                |
| Inline `Metadata` objects in `predicas/page.tsx` and `[topic]/page.tsx` (§5.2)                                                                                           | Both pages still build `Metadata` inline instead of delegating to `@lib/metadata` / `@lib/sermonMetadata`                                                                                                       | No active ticket                                |
| `buildOgImage` uses `\|\|` instead of `??` (§5.2, §8.5)                                                                                                                  | `apps/web/lib/metadata.ts` lines 42–43 (`width \|\| 1200`, `height \|\| 630`) still use logical-or (minor quirk)                                                                                                | No active ticket                                |

#### Open tickets

| Finding / scope                                                                          | Current reality                                                                          | Ticket                                                   |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Relocate `PostActions` / `LikeButton` / `ShareButton` out of `blog-post-details/` (§2.1) | Shared blog/sermon action components still live under `features/blog-post-details/`      | **`ICR-102`** (Todo)                                     |
| CMS-driven `/who-is-jesus` page (§5.1)                                                   | `who-is-jesus/page.tsx` returns synchronous `notFound()` until the CMS-backed page lands | **`ICR-24`** (Backlog)                                   |
| Future Landing Page component resolver (§2.3, §11.7)                                     | Old `component-resolver` was deleted; typed Landing Page resolver remains future work    | **`ICR-20`** (Backlog)                                   |
| `apps/admin` Firebase orphan-account invite hardening                                    | Remains open / In Testing in `apps/admin` after `PR #214` reverted `PR #202` (`cbf5f7e`) | **`ICR-182`** (open / In Testing after `PR #214` revert) |

### 🆕 New findings (not in the original body)

1. **Animation drift (§3.5).** The framer-motion stagger delay is no longer uniform `index * 0.1` — `BlogPostCard` uses `0.1`, `IconCard` `0.15`, `OurMissionSection` `0.2`. Separately, the `animate-in` / `slide-in-from-*` utilities in markup have **no backing plugin** (no `tailwindcss-animate` under Tailwind v4) and are likely **inert** — worth confirming those transitions still render.
2. **Inline-metadata regression (§5.2).** `[locale]/[topic]/page.tsx` and `predicas/page.tsx` build `Metadata` **inline** again instead of delegating to `lib/metadata.ts`; a parallel `lib/sermonMetadata.ts` was added. The "pages contain zero inline metadata objects" claim no longer holds.
3. **Signed Draft Mode preview.** Editor preview uses signed Next.js Draft Mode links (`GET /api/preview` + `POST /api/preview/exit`, using `@idcr/content/preview` and `CONTENT_PREVIEW_SECRET`), replacing iframe-based client preview wrappers.
4. **`who-is-jesus/page.tsx` intentionally returns `notFound()` synchronously** (both page and `generateMetadata`, with `/who-is-jesus` omitted from `sitemap.ts`) until `ICR-24` lands the CMS-driven page — an explicit exception to the §5.1 async page signature (`ICR-32`).
5. **`like.service` migrated to a discriminated-union `LikesOutcome`** (no longer throws) — a _good_ evolution that matches the repo's "functional-first, model failures as return values" rule (now cited in `CLAUDE.md` via `ICR-38`); `contact.service` still throws (live observation, no active cleanup ticket).

### Finding → ticket map

| Doc reference                                         | Ticket(s) & status                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §10 "Candidates to standardize" (encode the baseline) | **`ICR-38`** (done — encoded in `CLAUDE.md`)                                                                                                                                                                                                                                                                  |
| §9 / §11.1 — converge the shadcn ↔ hand-rolled seam   | `ICR-240`, `ICR-241`, `ICR-37`, `ICR-23`, `ICR-244`, `ICR-247`–`ICR-251` (done) — target spec: [`design-system.md`](design-system.md)                                                                                                                                                                         |
| §11.2 — Zod at boundaries + escape email HTML         | `ICR-33` (done)                                                                                                                                                                                                                                                                                               |
| §11.3 — parallelize getters with `Promise.all`        | `ICR-31` / `ICR-42` (canceled — sequential fetches remain a live observation, no active ticket)                                                                                                                                                                                                               |
| §11.4 — real 404s + error/loading boundaries          | `ICR-32` (done; `ICR-24` Backlog for `/who-is-jesus`)                                                                                                                                                                                                                                                         |
| §11.5 — unify error-handling contracts                | Live observation (`like.service` returns `LikesOutcome`, `contact.service` throws — no active ticket)                                                                                                                                                                                                         |
| §11.6 — standardize route-handler skeleton            | `ICR-152` (done — typed `/api/subscribe` response); `ICR-33` (done — `/api/likes` Zod); 6 live routes still mix skeletons (no active ticket)                                                                                                                                                                  |
| §11.7 — typed component-resolver                      | Old resolver deleted; **`ICR-20`** (Backlog — future Landing Page resolver)                                                                                                                                                                                                                                   |
| §11.8 — single locale source of truth                 | `ICR-30` (done in `apps/web`; `@idcr/content` is canonical)                                                                                                                                                                                                                                                   |
| §11.9 — dead code + class-composition bugs            | `ICR-30` (done), `ICR-37` (done)                                                                                                                                                                                                                                                                              |
| §11.10 — centralize DB name & shared constants        | `ICR-153` (done — `getWebsiteDb(client)` + `@idcr/content` constants)                                                                                                                                                                                                                                         |
| Related surface findings                              | **`ICR-102`** (Todo — relocate blog action comps, §2.1), `ICR-99` / `ICR-103` (done — hydration, §4), `ICR-157` (done — Mongo `maxPoolSize`, §6.3), `ICR-27` (done — Framer Motion `LazyMotion`, §3.5), `ICR-134` (done — Prettier), **`ICR-182`** (open / In Testing in `apps/admin` after `PR #214` revert) |

---

## How to read this

Patterns are tagged so you can triage them at a glance:

- ✅ **Strong & consistent** — applied the same way across the codebase. Good candidate to standardize/encode in harness memory.
- 🟡 **Dominant but leaky** — there's a clear majority convention plus exceptions. Standardize the majority _and_ note the exception as "don't do this".
- 🔴 **Inconsistent / debt** — two or more competing styles, dead code, or a latent bug. Resolve _before_ encoding, otherwise the harness will cargo-cult the wrong half.

---

## 1. The mental model (the strategy)

The whole codebase is organized around one idea: **content lives in MongoDB (`website*`, authored in `apps/admin`), the page is the only place that fetches it, and everything below the page is a pure presentational sink.** State and interactivity are pushed to the smallest possible leaf.

```
MongoDB (website*) ──> apps/web/lib/content/get*.ts ──> RSC page ──(typed props)──> presentational component
                                                           │
                                                           └─ a few "use client" leaves (LikeButton, ShareButton, forms, menus)

MongoDB (website*) ──> src/service/*.service.ts ──> API route handler / Server Action   (public writes: likes + contact)
```

Five load-bearing conventions fall out of this and recur everywhere:

1. ✅ **Fetch-in-page, render-in-component.** Components never fetch. An `async` page (or the locale layout, for chrome) calls `get*` getters and threads the result down as a single `content={...}` (or `posts={...}`) prop. The _only_ exception is a client-side **write** (`LikeButton` POSTs to `/api/likes`), and even there the _initial_ state arrives as server props.
2. ✅ **RSC-by-default; `'use client'` only to buy a hook or a browser API.** No directive unless the file needs `useState`/`useActionState`/`useTranslations`/`framer-motion`/`navigator.*`.
3. ✅ **Read and write paths stay separate** (`lib/content/*` read-only CMS readers vs. `src/service/*` public writes) and only meet on article/sermon detail routes (`blog/[slug]`, `predicas/[slug]`).
4. ✅ **On-demand revalidation, not time-based.** Every published content read uses `createCachedReader()` (`unstable_cache` tagged `"site-content"`); `apps/admin` calls `POST /api/revalidate` on publish → `revalidateSiteContent()` (`revalidateTag("site-content", { expire: 0 })`).
5. ✅ **Folder-per-thing + barrel.** Each component/feature is a lowercase-dash folder with `PascalCase.tsx` + an `index.ts` re-export; each content domain has its own `get*.ts` in `apps/web/lib/content/`.

> **The single most important meta-observation:** the component/UI layer is **two systems wearing one coat** — a _shadcn/ui-derived_ primitive layer and a _hand-rolled bespoke_ layer. Almost every inconsistency in this document is the seam between them (see §9). Knowing which half a file belongs to predicts its variant strategy, its file layout, its color system, and its `type`-vs-`interface` choice. Decide which half is canonical before standardizing anything in the UI layer.

---

## 2. Component patterns

### 2.1 The server/client split — "client islands at the leaves"

🟡 The intended pattern is an RSC parent orchestrating tiny client leaves. `blog-post-details/` is the textbook execution:

```
BlogPostDetails (RSC)            ← receives all data as props, distributes it
├─ BlogPostHeader   (client: i18n only)
├─ BlogPostContent  (RSC: rich-text → React)
├─ FeaturedImage    (RSC)
├─ PostActions      (RSC shell)  ← exists only to hand `initial*` server data to:
│  ├─ LikeButton    (client: optimistic toggle)
│  └─ ShareButton   (client: native share / modal)
└─ RelatedArticles  (RSC)
   └─ RelatedArticleLink (client: analytics-on-click wrapper)
```

`PostActions` and `RelatedArticleLink` exist _purely to keep the `'use client'` boundary at the leaf_ — that's the granularity philosophy: **split a file wherever you cross an interactivity boundary or hit something independently reusable/testable.**

🔴 The boundary is sometimes drawn too high: `CreedSection` is marked `'use client'` but has _no_ client behavior; `BlogPostHeader`/`AuthorInfo` are client only to read `useTranslations`/`useLocale`, which an RSC could do with `getTranslations`. Standardize "client only when you need a hook/browser API; i18n alone is not a reason on the server side."

> **Status 2026-12-25:** blog split HOLDS. `AuthorInfo` is still client only for `useLocale`. Relocating `ShareButton`/`LikeButton`/`PostActions` out of `blog-post-details/` is tracked in **`ICR-102`** (Todo).

### 2.2 The server-wrapper / variant-selector

🟡 `NavbarWrapper → Navbar` reads `usePathname()` and picks a `variant` (`"overlay"` on home, `"solid"` elsewhere), then delegates. Note both are `'use client'`, so it's a _variant selector_, not a true server-wrapper-over-island. Still a clean separation worth naming.

### 2.3 CMS-driven rendering — the component resolver

🔴 `features/component-resolver/component-resolver.tsx` was previously a "CMS sections array → React" `switch` on `__typename`, mapping only `ComponentCta` on `blog/page.tsx`.

> **Status 2026-12-25: STALE — the `component-resolver` was deleted.** There is no `features/component-resolver/` directory, no `__typename` switch, and no eslint-disabled `any` cast anywhere in components. `ComponentCta` is now imported and rendered **directly** by the pages that use it. The "promote to a typed const-map" recommendation is therefore moot for the deleted code; the general **Landing Page** resolver is future work under **`ICR-20`** (Backlog).

### 2.4 Prop shape

🟡 CMS-backed components take a single `content` object; list components take a named array (`posts`, `images`, `links`, `menuItems`). The _type_ of `content` lives in three different homes depending on the file: inline in the component, in a local `types.ts`, or imported from `lib/content/types`. Pick one home (recommend: local `types.ts` per feature, or `lib/content/types` for shared CMS view shapes).

> **Status 2026-12-25:** HOLDS; **inline** is now the dominant of the three homes.

---

## 3. Styling & design-system patterns

> **Ratified rule — Design system first (ICR-244):** Every UI change uses `@idcr/ui` primitives and
> semantic tokens first (`docs/architecture/design-system.md` §4). If a reusable primitive is
> missing, add it to `packages/ui` (folder+barrel, pointer-aware hit targets, zero `next-intl`,
> Changeset, and a `/design-system` catalog section) rather than building a local copy; app-local
> components are for domain or feature compositions only. Non-CSS surfaces (emails, PDFs, manifests,
> `themeColor`, offline HTML, featured cards) derive all colors and font stacks from `BRAND_COLORS`,
> `BRAND_DARK_COLORS`, `BRAND_FONTS`, and `hexToRgba`. Media-overlay and brand-mark color exceptions
> require an inline `ds-allow: <category> — <reason>` comment. Enforced locally by
> `pnpm verify:design-system` (`design-system.md` §11).

### 3.1 Class composition

✅ `cn()` = `twMerge(clsx(...))` (`src/utils/cn.ts`) is the standard. The convention is **base classes first, caller `className` last**, so consumers override via tailwind-merge last-wins:

```tsx
className={cn("flex h-9 w-full rounded-md border …", className)}   // input.tsx
```

🔴 But `cn()` adoption is **partial**. Several components interpolate with raw template literals instead — which means a caller's `className` is _appended but cannot override_, and an undefined `className` can render a literal `"undefined"` class:

```tsx
// content/Content.tsx — BUG: renders `… sm:py-24 undefined` when className is omitted
className={`py-16 text-center sm:py-24 ${className}`}
// Header.tsx, MainMenuDesktop.tsx — conditional classes via template literal, not cn()
```

🔴 **Dead code:** `src/utils/classNames.ts` (`filter(Boolean).join(' ')`) is a pre-`cn()` helper with zero real callers — delete it before someone copies it. Standardize: **always `cn()`, never template-literal class interpolation.**

> **Status 2026-12-25:** `cn()` moved to `packages/ui/src/cn.ts` (import via `@idcr/ui`); `src/utils/cn.ts` no longer exists. Since `ICR-248` the apps no longer declare `clsx` or `tailwind-merge`; only `@idcr/ui` does.
> **Status 2026-12-10 (ICR-37):** `Content.tsx` was deleted as dead code; `Header.tsx`, `MainMenuDesktop.tsx`, `MainMenuMobile.tsx`, `Container.tsx`, `BibleVerse.tsx`, `SocialLinks.tsx`, and `LoadingSpinner` now use `cn()`.
> **Status 2026-12-24 (ICR-30):** **Resolved.** `src/utils/classNames.ts` was deleted.

### 3.2 Variants — three competing strategies

🔴 There is no single variant strategy:

| Strategy                         | Where             | Example                                                                                  |
| -------------------------------- | ----------------- | ---------------------------------------------------------------------------------------- |
| `class-variance-authority` (cva) | shadcn layer      | `Button`, `Toast`, `Label` (`buttonVariants = cva(base, { variants, defaultVariants })`) |
| `keyof typeof` const-map         | hand-rolled layer | `Container` (`sizeMap`), `Typography` (`VARIANT_STYLES`)                                 |
| inline ternary on a union prop   | hand-rolled layer | `Divider`                                                                                |

`Toast`, `Typography` and `Container` live in `@idcr/ui` since ICR-247. No `compoundVariants` anywhere. `label.tsx` calls `cva` with a base string and **no variants** (pointless boilerplate). The const-map approach is actually closer to the project's stated "const map over enum" preference; the cva approach is more powerful for multi-axis variants. **Decision needed before standardizing.**

> **Status 2026-12-25: RESOLVED.** Converged across `@idcr/ui` and `apps/web` (`ICR-241` / `ICR-37` / `ICR-247`): `cva` + `*Variants` for multi-axis variants and `keyof typeof` const-maps for single-axis variants; `label.tsx` / `form.tsx` local boilerplate retired.

### 3.3 Color / design tokens

🔴 Two color systems coexist:

- ✅ **Semantic CSS-variable tokens** in the shadcn layer + most feature components: `bg-card`, `text-muted-foreground`, `bg-primary`, `border-input`, `focus-visible:ring-ring`. Theme-able, dark-mode-automatic. **This is the right system.**
- 🔴 **Raw Tailwind palette, hand-paired for dark mode** in the hand-rolled layer: `text-gray-900 dark:text-gray-100`, `border-gray-200 dark:border-gray-700`, `Footer`'s `bg-slate-900`. Ignores the token system and must be manually dark-mode-paired everywhere.

Standardize on the semantic tokens; treat raw `gray-*`/`slate-*` as a smell.

> **Status 2026-12-10 (ICR-37):** **Resolved in `apps/web`.** All raw Tailwind palette classes (`gray-*`, `slate-*`, `red-*`, `green-*`, `amber-*`, `yellow-*`) and undefined `primary-light`/`primary-navy` utilities were replaced with semantic tokens (guarded by `apps/web/src/design-tokens.test.ts`), `Footer` uses the `.dark` token scope, and `apps/web` now ships system dark mode with `ThemeToggle`.

> **Status 2026-12-09 (ICR-240):** feedback and status colour now has semantic tokens too:
> `info`, `warning`, `success` and `review`, each as `-fg` / `-bg` / `-border` (`text-info-fg`,
> `bg-warning-bg`, `border-success-border`, …), dark-mode-automatic like the rest. Use them instead
> of raw `blue-*`, `amber-*`, `emerald-*` and `purple-*`. Foreground error text uses
> `text-destructive-text`, never `text-destructive` (a background colour). Values and ratios:
> `design-system.md` §3a and §3d.

### 3.4 Typography

> **Status 2026-12-11 (ICR-247):** `Typography`, `Toast`, `Container` and the other primitives named here now live in `@idcr/ui` (`packages/ui/src/components/`); the type scale is documented in `design-system.md` §4a. Paths below that name `apps/web/src/components/ui/` for these are historical.

🟡 `Typography` centralizes text styles via a smart **`component` (semantic element) vs `variant` (visual style)** split — you can render an `h2`-styled `<p>`. Good idea. Two caveats to resolve before promoting it:

- 🔴 **Three competing type ramps.** `SectionHeader` and `IconCard` hand-roll `font-serif text-4xl font-bold` headings _outside_ `Typography`, and `Typography`'s scale has **no `font-serif`** at all — so the serif display style is unreachable through the central component. There are effectively three places that decide what an `<h2>` looks like.
- 🔴 `Typography`'s `h2` bakes in **margins** (`mt-7 mb-4 …`), coupling vertical rhythm to the text primitive.

> **Status 2026-12-10 (ICR-37):** **Resolved.** `Typography` now applies `font-serif` on `h1`–`h3` and `font-sans` on `h4`–`h6`/body/caption/overline with semantic tokens only; baked-in vertical margins were moved out of `Typography` into `articlePreset` (`apps/web/lib/content/rich-text/presets.tsx`); and `SectionHeader` and `IconCard` delegate headings to `Typography` with optional `headingAs` props.

### 3.5 Animation

✅ Two clean, consistent systems: `tailwindcss-animate`-style utilities (`animate-in slide-in-from-top-5`) for simple entrances, and **framer-motion** for scroll-reveal — always `initial`/`whileInView`/`viewport={{ once: true }}` with a `delay: index * 0.1` stagger (`BlogPostCard`, `OurMissionSection`). Consistent enough to standardize verbatim.

> **Status 2026-12-25: CHANGED — two caveats (live observation).** (1) The framer-motion stagger is **not** uniformly `index * 0.1`: `BlogPostCard` = `0.1`, `IconCard` = `0.15`, `OurMissionSection` = `0.2`. (2) The `animate-in` / `slide-in-from-*` utilities have **no backing plugin** installed (no `tailwindcss-animate` under Tailwind v4) and are likely **inert** — confirm those entrance transitions still render before standardizing this pattern.

> **Status 2026-12-10 (ICR-27):** Framer Motion is imported only through `@src/components/ui/motion`, which re-exports `m` and wraps each component's tree in `<MotionScope>` (`LazyMotion` with `domAnimation`, `strict`). Use `m.div`, never `motion.div`; ESLint enforces it. See [`bundle-size.md`](bundle-size.md). The stagger-drift notes above still apply.

### 3.6 Accessibility

✅ Good discipline in the interactive layer: token-based `focus-visible:ring-ring` on every interactive primitive, `aria-hidden` on decorative icons, `sr-only` text wired to i18n, and `form.tsx` correctly threads `aria-describedby`/`aria-invalid`/`useId()`. 🟡 Thinner in presentational components (`IconCard` hard-codes `<h3>`, `SectionHeader` hard-codes `<h2>` — heading order is the caller's responsibility with no guardrails).

> **Status 2026-12-10 (ICR-37):** `form.tsx` was deleted as dead code (`apps/web` forms use `@idcr/ui` primitives directly). `IconCard` (`headingAs?: "h2" | "h3" | "h4"`) and `SectionHeader` (`headingAs?: "h1" | "h2" | "h3"`) now accept heading-level props instead of hardcoding `<h3>`/`<h2>`, and `Divider` sets `aria-orientation`.

---

## 4. Interactivity idioms

✅ **`useSyncExternalStore` is the house idiom** for "read a browser-only value without a hydration flash." Used identically in `ShareButton` (`navigator.share` feature-detect, server snapshot `false`) and `ConsentBanner` (`localStorage` consent, server snapshot `"pending"`). Strong, repeatable pattern — good standardization candidate.

🟡 **Optimistic updates are hand-rolled, not `useOptimistic`.** `LikeButton` snapshots `previousState`, applies optimistically, reconciles on resolve / rolls back on catch, and guards double-fire with a `pendingRef`. Works, but worth deciding whether React 19's `useOptimistic` should be the standard going forward. (One known caveat: `like.service` returns a count computed from the _pre-update_ doc, so concurrent likes can return a stale count — see §6.)

✅ `Portal` = mounted-gate + `createPortal` to `#portal` (falls back to `document.body`).

> **Status 2026-12-25:** all §4 idioms HOLD (`useSyncExternalStore` ×2, hand-rolled `LikeButton` optimistic, `Portal`); `useOptimistic` is still not adopted anywhere. **`ICR-99` (2026-12-09, done):** the suspected `ShareButton` `useSyncExternalStore` hydration mismatch (React `#418`) is not one. The idiom is hydration-safe: React hydrates with the server snapshot (`false`), so the first client render matches the SSR markup, and only then re-renders with the client snapshot (`!!navigator.share`). `ShareButton.test.tsx` now proves it with `renderToString` → `hydrateRoot` tests (both locales, with and without `navigator.share`, plus a harness control that must see a mismatch) and covers native share vs the desktop dialog. A 16-load staging matrix (blog + sermon detail, `es-AR`/`en-US`, UTC/Buenos Aires, desktop/mobile) showed no hydration errors. The `#418`s seen in `ICR-39`/`46` QA were runtime-zone dates, fixed by `ICR-103`.

---

## 5. App Router patterns

### 5.1 Page signature

✅ Every data page is `async` with promise params, awaited, then `setRequestLocale`:

```tsx
export default async function CommunityPage({
  params,
}: Readonly<{ params: Promise<{ locale: string }> }>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isEnabled = await shouldUseDraftMode();
  // … getters …
}
```

🟡 `params` is `Readonly<…>`-wrapped consistently, but the `{ locale: string }` shape is **re-declared in every file** — a tidy DRY opportunity (one shared `LocalePageProps`). `searchParams` is never used anywhere, so there's no precedent for it yet.

> **Status 2026-12-25:** HOLDS with two wrinkles: dynamic pages (`blog/[slug]`, `[topic]`, `predicas/[slug]`) now use **named local prop types** (`PostDetailsPageProps`, etc.) rather than the inline shape — still no shared `LocalePageProps`. Exception: `who-is-jesus/page.tsx` is a synchronous `notFound()` guard until `ICR-24` (Backlog) lands the CMS-driven page (`ICR-32`). `searchParams` still unused.

### 5.2 Metadata / SEO

✅ Every page exports `async generateMetadata` that awaits params and delegates **entirely** to `lib/metadata.ts` (`buildPageMetadata` / `buildArticleMetadata` / `buildArticleJsonLd`). Pages contain zero inline metadata objects. hreflang alternates come from one helper (`buildLocaleAlternates`). The locale layout owns the title _template_ (`"%s | Iglesia de Cristo Redentor"`) + `metadataBase`. This is one of the cleanest, most consistent subsystems — standardize as-is. (Minor: `buildOgImage` uses `||` instead of the house `??`.)

> **Status 2026-12-25: CHANGED (live observation).** `[locale]/[topic]/page.tsx` and `predicas/page.tsx` build `Metadata` **inline** instead of delegating; `lib/sermonMetadata.ts` was added alongside `lib/metadata.ts`. The "zero inline metadata objects" claim no longer holds (no active cleanup ticket). Layout title-template + `metadataBase` still HOLD; `buildOgImage` still uses `||` (`apps/web/lib/metadata.ts` lines 42–43). `@lib/metadata` and `@lib/sermonMetadata` builders are now codified in `CLAUDE.md` (`ICR-38`).

### 5.3 Layout composition

✅ **Root layout renders no `<html>`/`<body>`** — it mounts only `ThemeHeadBridge` (`useServerInsertedHTML` + `@idcr/ui/theme` `ThemeProvider`) before `{children}` so Next.js 16 `<html id="__next_error__">` recovery shells (from `notFound()` and root layout crashes) execute the pre-hydration theme script before first paint, paired with `PreserveHtmlTheme` (`useLayoutEffect`) in `not-found.tsx` and `global-error.tsx` to preserve `<html>`'s theme attributes across React 19's `createRoot(document)` commit. The **locale layout owns `<html>`/`<body>`**, fonts (`fontVariables` from `@idcr/ui/fonts`), providers (`ThemeProvider` from `@idcr/ui/theme` wrapping `NextIntlClientProvider`), GTM/consent/analytics, and all chrome (`Navbar → children → SubscribeBanner → Footer → ConsentBanner → Toaster`). Chrome content (nav/footer/subscribe) is fetched **once in the layout**, never re-fetched by pages. Clean ownership.

> **Status 2026-12-25:** HOLDS (codified in `CLAUDE.md` via `ICR-38`). **Updated `ICR-254` (2026-12-24):** `app/layout.tsx` now mounts `ThemeHeadBridge` alongside `{children}` (still no `<html>`/`<body>`) so Next.js 16 `__next_error__` recovery shells inherit the pre-hydration theme script before first paint.

### 5.4 Route handlers

🔴 The five `api/*` handlers are the **least consistent** subsystem:

| Axis           | Variants seen                                                       |
| -------------- | ------------------------------------------------------------------- |
| Request type   | `NextRequest` (likes) vs `Request` (subscribe, revalidate, draft)   |
| Response       | `NextResponse.json` vs raw `new Response(...)`                      |
| Error handling | `try/catch` in 2 of 5; none in revalidate/draft                     |
| Validation     | **all manual** (`if (!email)`, `typeof slug !== "string"`) — no Zod |

The `revalidate` handler also passes a non-standard second arg: `revalidateTag("site-content", "max")` — verify against the installed Next 16 API. Pick one handler skeleton (recommend `NextRequest` + `NextResponse.json` + `try/catch` + Zod) and standardize it.

> **Status 2026-12-25: PARTIALLY RESOLVED.** `apps/web/src/app/api/` now has **6** live routes (`cron/likes-retention`, `likes`, `preview`, `preview/exit`, `revalidate`, `subscribe`). `/api/subscribe` validates with **Zod `safeParse`** and enforces a shared compiler-checked `SubscribeResponseBody` union (`ICR-152`, `apps/web/src/service/subscribe.types.ts` + `subscribe.types.test-d.ts`). `/api/likes` (`GET` and `POST`) validates with Zod (`ICR-33`, `src/app/api/likes/schema.ts`, reusing `@idcr/content`'s `slugSchema` + `predicas/` support) and returns HTTP `400` for malformed JSON or invalid `slug`. `revalidateTag("site-content", { expire: 0 })` (in `lib/content/cache.ts#revalidateSiteContent`) handles immediate cache invalidation on publish. Mixed `NextRequest`/`Request`, `NextResponse.json`/`Response`, and `try/catch` skeletons remain a live observation with no active unification ticket.

### 5.5 Error / not-found

🔴 `notFound()` is used in exactly one place (locale guard in the layout). `blog/[slug]` **soft-fails** a missing post with `<div>Post not found</div>` at HTTP 200 instead of calling `notFound()` — a real anti-pattern. There is **no `error.tsx`** and **no `loading.tsx`/`<Suspense>`** anywhere. `not-found.tsx` is a full-document page (renders its own `<html>`/`<body>`) because the root layout is bare.

> **Status 2026-12-24 (ICR-32): RESOLVED.** `error.tsx` (`app/[locale]/error.tsx` + `app/global-error.tsx` with `Sentry.captureException`, ICR-111/ICR-117) and `app/[locale]/loading.tsx` (design-system `Container` + `Skeleton`, semantic tokens, polite `role="status"` + `sr-only` `status.sr-loading`) are in place. `notFound()` now guards missing entries in both render and `generateMetadata` across `blog/[slug]`, `predicas/[slug]`, `[topic]`, and `who-is-jesus` (until `ICR-24`), plus the invalid-locale guards in `[locale]/layout.tsx` and `[locale]/page.tsx`. Because `[locale]/loading.tsx` wraps every child page and Next.js's `<MetadataOutlet />` inside a `<Suspense>` boundary (which catches `NEXT_HTTP_ERROR_FALLBACK;404` at HTTP `200` even with `htmlLimitedBots: /.*/`), `src/proxy.ts` overwrites an internal `x-idcr-pathname` request header and `[locale]/layout.tsx` runs `assertLocaleRouteExists` (`src/lib/route-not-found.ts`, sharing the `React.cache`-backed content getters) **outside** `<Suspense>` — aborting the SSR shell (`onShellError`) with a real HTTP `404` for every user agent before `[locale]/loading.tsx` streams.

### 5.6 Parallelization

🔴 **No `Promise.all` in pages or layout.** Pages and the locale layout still fetch independent content getters **sequentially** (home = 4 serial calls; layout = 3 before any page renders). The getters are independent — parallelizing them with `Promise.all` remains a clear perf win.

> **Status 2026-12-25:** HOLDS as a live observation — `ICR-31` and `ICR-42` were canceled; there is no active cleanup ticket.

---

## 6. Data layer patterns

### 6.1 The content getter convention (`apps/web/lib/content/`)

✅ Content reads live under **`apps/web/lib/content/get*.ts`** and follow a consistent MongoDB reader pattern built on `@idcr/content`:

```ts
async function fetchSection(
  name: string,
  locale: Locale,
  isDraftMode: boolean,
) {
  const db = await requireContentDb();
  const snap = snapshotKey(isDraftMode);
  const doc = await db
    .collection<StoredEnvelope<SectionFields>>(COLLECTIONS.sections)
    .findOne({ [`${snap}.machineName`]: name });
  const fields = resolveSnapshot(doc, isDraftMode);
  if (!doc || !fields) return undefined;
  // resolve localized fields + media via loadMediaMap()
}

const publishedSectionReader = createCachedReader(
  "section",
  (name: string, locale: Locale) => fetchSection(name, locale, false),
);
const draftSectionReader = createCachedReader(
  "section-draft",
  (name: string, locale: Locale) => fetchSection(name, locale, true),
);
```

Conventions: `machineName` (or `slug` / `internalName`) as the lookup key, `requireContentDb()` for fail-closed DB acquisition, `resolveSnapshot(doc, isDraftMode)` + `resolveLocalized(field, locale)` for snapshot and locale extraction, `createCachedReader()` (`React.cache` + `unstable_cache` tagged `"site-content"` for published; `React.cache`-only for draft), and typed `*View` return shapes from `lib/content/types.ts`. Signature stays `(name, locale, isDraftMode = false)`.

### 6.2 Caching, draft mode, and TipTap rich text

- ✅ **`createCachedReader()` (`lib/content/cache.ts`)** separates published (`React.cache` + `unstable_cache` tagged `SITE_CONTENT_CACHE_TAG = "site-content"`) from draft (`React.cache` only, never touching `unstable_cache`), and `revalidateSiteContent()` expires the tag immediately (`{ expire: 0 }`).
- ✅ **`shouldUseDraftMode()` (`lib/content/draft-mode.ts`)** returns `true` when signed Draft Mode (`GET /api/preview`) is active or in always-draft environments (`NODE_ENV=development`, `VERCEL_ENV=preview`, staging).
- ✅ **TipTap rich text is unified** under `apps/web/lib/content/rich-text/` (`render.tsx`, `presets.tsx`, `sermon-preset.tsx`), backed by `@idcr/content/rich-text` and `@idcr/content/tiptap`.

### 6.3 Services & the adapter pattern

✅ **Mailing** is the cleanest service: a factory + adapter, memoized via a module singleton, env-selected by `MAIL_PROVIDER`:

```ts
let emailAdapter: EmailAdapter | null = null;
function getEmailAdapter(): EmailAdapter {
  if (emailAdapter) return emailAdapter;
  switch (process.env.MAIL_PROVIDER) {
    case "sendgrid":
      emailAdapter = createSendGridAdapter();
      break;
    case "resend":
      emailAdapter = createResendAdapter();
      break;
    default:
      throw new Error(`Invalid MAIL_PROVIDER: …`);
  }
  return emailAdapter;
}
```

`EmailAdapter { sendEmail(content): Promise<boolean> }` (`interface`), adapters are `create*Adapter()` factories returning an object literal, send errors swallowed → `false`. Idiomatic — good standardization candidate.

✅ **`like.service.ts`** is the best-engineered file: typed docs, atomic Mongo operators (`$addToSet`+`$inc`+`$setOnInsert`, `$pull`+`$inc`), `upsert: true`, visitor de-dup. 🟡 Caveat: returned `count` is computed from the _pre-update_ doc, so concurrent likes can read stale (the _write_ is still atomic).

🔴 **Mongo client** (`database.service.ts`): correct dev-only HMR-survival global singleton, but `connect()` pings `admin` on **every** call (per-request overhead) and **swallows errors → returns `undefined`**, forcing a duplicated `if (!client) throw …` guard in 4 call sites. DB name `"website"` + collection names are hardcoded string literals everywhere (no central constants).

🔴 `subscribe.ts` is a **client-side fetch wrapper misfiled** under `service/` (every other `*.service.ts` is server-side).

> **Status 2026-12-25:** Mailing HOLDS (codified in `CLAUDE.md` via `ICR-38`). `like.service.ts` returns a discriminated-union `LikesOutcome` instead of throwing (now cited as the canonical pattern in `CLAUDE.md` via `ICR-38`; the stale pre-update `count` caveat remains, now `Math.max(..., 0)`). `database.service.ts` **resolved**: the per-call `admin` ping was removed (`ICR-113`), it `Sentry.captureException`s on failure (`ICR-117`), `maxPoolSize` is capped in `MONGODB_OPTIONS` (`ICR-157`), hardcoded `"website"` DB literals were replaced by `getWebsiteDb(client)` (`ICR-153`), and `COLLECTIONS` / `SITE_CONTENT_CACHE_TAG` live in `@idcr/content`. `subscribe.ts` remains a client fetch wrapper under `service/` (now consuming shared `subscribe.types.ts`, `ICR-152`).
> **Status 2026-12-24 (`ICR-30`):** Dead `src/constants.ts` (which held only unused `revalidateDuration = 60`) was deleted.

### 6.4 Error-handling contracts

🔴 Five different contracts coexist — worth unifying before encoding:

| Layer                             | Contract                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| Content getters (`lib/content/*`) | fail closed on DB unavailability via `requireContentDb()`; `undefined` when missing |
| Mongo services                    | `like.service` returns discriminated union; `contact.service` re-throws             |
| `connect()`                       | try/catch → `console.error` + Sentry → **return `undefined`**                       |
| Mail adapters                     | try/catch → `console.error` → **return `false`**                                    |
| API routes / Server Action        | try/catch → `console.error` → typed `NextResponse.json({error}, {status})`          |

Logging is uniformly `console.*` (no structured logger / Sentry, unlike sibling projects).

> **Status 2026-12-25: CHANGED.** The "no Sentry" line is **false** — `@sentry/nextjs` is fully wired (instrumentation + edge/server configs + `captureException` in `global-error.tsx` and `database.service.ts`) via `ICR-117`. On the Mongo layer, `like.service.ts` returns a discriminated-union `LikesOutcome` (codified as the canonical failure-return pattern in `CLAUDE.md` via `ICR-38`), while `contact.service.ts` still re-throws — remaining a live observation with no active cleanup ticket.

---

## 7. Forms & validation

🟡 **Two form architectures**, both correctly using **`useActionState`** (not the deprecated `useFormState`) + `isPending` → `<LoadingSpinner>`:

- **`ContactForm`** — config-driven Server Action. MongoDB `globals` supplies `formFields[]` (via `lib/content/getContactForm.ts`); the component switches on `field.type` to call factory helpers in `formFields.tsx`; `requiredFields` is derived from the same config and passed into the action. Clean, data-driven.
- **`SubscribeForm` / `SubscribeBanner`** — inline-closure actions calling the `subscribe()` service + analytics. 🔴 The two are near-duplicates with copy-pasted action bodies — hoist the shared action.

🔴 **Validation is the biggest gap vs. the stated rules.** `zod` + `@hookform/resolvers` are installed but **used in zero files**. Every boundary hand-rolls validation: the contact action uses a manual required-loop + email regex; `/api/subscribe` does `if (!email)`; `/api/likes` does `typeof slug !== "string"`. The project rule "validate external input with Zod at boundaries" is currently aspirational. ⚷ The email template (`template-engine.ts`) also does **raw `{{placeholder}}` replacement with no HTML escaping** — user-supplied contact fields are injected unescaped into the notification email (HTML-injection surface).

> **Status 2026-12-25 (`ICR-106`, `ICR-112`, `ICR-33`, `ICR-30`): RESOLVED.** `SubscribeForm` was removed — the newsletter UI is a single `SubscribeBanner`, so the "two copy-pasted near-duplicates" is obsolete. All three public boundaries (`/api/subscribe`, `contactFormAction.ts` via `contactFormSchema.ts`, and `/api/likes` via `schema.ts` + `@idcr/content` `slugSchema` + `predicas/` support) now validate with Zod `safeParse`. `template-engine.ts` HTML-escapes all plain-text placeholders by default (`src/utils/escapeHtml.ts`) in a single `$`-safe pass, preserves `\n`/`\r\n` as `<br>` after escaping for `contact-form` `message`, and escapes `imageUrl` in `post-notification.email.ts`. Unused `react-hook-form` and `@hookform/resolvers` were removed from `apps/web/package.json` in `ICR-30`.

---

## 8. TypeScript & naming conventions

### 8.1 Naming — ✅ strong and consistent

- **PascalCase** components; **lowercase-dash** directories (`icon-card`, `our-mission-cta`, `come-meet-us`).
- **`handle*`** event handlers (`handleClick`, `handleCopyLink`, `handleContactFormSubmission`); **`on*`** callback props.
- **Auxiliary-verb booleans** (`isLoading`, `isPending`, `hasLiked`, `isNewVisitor`, `isEnabled`, `canNativeShare`).
- **File suffixes** are meaningful and consistent: `get*.ts` (content readers in `lib/content/`), `*.service.ts`, `*.adapter.ts`, `*.template.ts`; cva fns are `*Variants`; module consts are `SCREAMING_SNAKE` (`COLLECTIONS`, `MONGODB_OPTIONS`, `TEMPLATES`).
- **`Readonly<>`** consistently wraps page/metadata prop shapes.

> **Status 2026-12-25:** HOLDS (codified in `CLAUDE.md` via `ICR-38`).

### 8.2 `interface` vs `type` — 🔴 contradicts the stated rule

`CLAUDE.md` says "prefer `interface` over `type`." Actual adherence is ~60%. The shadcn layer + `lib/content/types` + service docs use `interface`; the hand-rolled component layer and `ContactDetails`/`MenuItem`/`BlogPost` use `type`. Predictable by which half of the seam a file is in.

> **Status 2026-12-25:** UI primitive props converged on `interface` in `@idcr/ui` (`ICR-241` / `ICR-37`), and the `interface`-for-object-shapes rule remains encoded in `CLAUDE.md` (`ICR-38`).

### 8.3 `satisfies` — 🔴 never used

The convention recommends `satisfies` for type validation; it appears in **zero** files. Const objects use `as const` instead.

> **Status 2026-12-25: STALE.** `satisfies` is now used in 7+ files, typically `as const satisfies Record<…>` (mostly the `/predica` + i18n message-key modules).

### 8.4 Exports — 🟡 named-by-default with a handful of defaults

"Named exports for components" is the majority rule, broken by a few default exports (`BlogPostDetails`, `InfoCommunity`, `BibleVerse`, `SocialLinks`, `LanguageSwitcher`, `LoadingSpinner`). `LoadingSpinner` breaks two rules at once (default export _and_ flat PascalCase file).

> **Status 2026-12-10 (ICR-37):** `LoadingSpinner` moved to folder+barrel (`ui/loading-spinner/LoadingSpinner.tsx` + `index.ts`) with a named export.
> **Status 2026-12-24 (ICR-23): RESOLVED.** All remaining default-exported components (`BlogPostDetails`, `SermonDetails`, `InfoCommunity`, `BibleVerse`, `SocialLinks`, `LanguageSwitcher`) were converted to named exports, all 28 folders under `apps/web/src/components/{ui,shared,features}/` now expose explicit named `index.ts` barrels, the sole cross-folder relative component import (`Footer.tsx` → `../social-links/SocialLinks`) was replaced with `@src/components/shared/social-links`, and all four invariants are guarded by `apps/web/src/component-conventions.test.ts`.

### 8.5 `??` vs `||` — ✅ mostly honored

Nullish coalescing is the norm where a value can be missing; the only stray `||` found is in `buildOgImage`.

> **Status 2026-12-25: CHANGED (live observation).** `buildOgImage` still uses `||` (`apps/web/lib/metadata.ts` lines 42–43), and a few value-defaulting `||` expressions remain in newer sermon/blog files and `Portal`'s `|| document.body` (minor quirk; no active cleanup ticket).

### 8.6 Ambient env typing

🟡 `environment.d.ts` augments `NodeJS.ProcessEnv` with literal unions for constrained vars (`VERCEL_ENV?: 'production'|'preview'|'development'`, `MAIL_PROVIDER: 'sendgrid'|'resend'`). Great DX, but it types most vars as required `string` though they're `undefined` at runtime — which is why services still hand-check `if (!process.env.X) throw`. The type "lies" about runtime presence.

> **Status 2026-12-25:** HOLDS. The file grew (Sentry/predica/broadcast vars) but the typed-augmentation pattern is unchanged.

---

## 9. The two-layer seam (read this before standardizing the UI)

Almost every 🔴 in this doc is the same fault line. The UI was **scaffolded with shadcn/ui and then selectively hand-curated**, and the two halves never fully reconciled:

| Dimension    | shadcn-derived layer                                  | hand-rolled layer                            |
| ------------ | ----------------------------------------------------- | -------------------------------------------- |
| File layout  | flat `name.tsx` (`card.tsx`, `input.tsx`, `form.tsx`) | folder + `Component.tsx` + `index.ts` barrel |
| Variants     | `cva` + `VariantProps`                                | `keyof typeof` const-map / ternary           |
| Polymorphism | `forwardRef` + `displayName` + Radix `Slot`/`asChild` | plain function, no ref forwarding            |
| Color        | semantic tokens (`bg-card`, `text-muted-foreground`)  | raw palette (`text-gray-900 dark:…`)         |
| Props type   | `interface` extending native attrs                    | `type` alias                                 |
| Class merge  | `cn()`                                                | sometimes template-literal interpolation     |

The tell: `button/Button.tsx` is byte-for-byte shadcn code (cva/Slot/forwardRef) but was **relocated** into the folder+barrel convention — so someone _started_ normalizing the shadcn primitives into the local convention and stopped. **Pick the canonical half (recommend: folder+barrel layout, semantic tokens, `cn()` everywhere, `interface` for props, cva for multi-axis variants and const-maps for single-axis) and converge, then encode that in harness memory.**

> **Status 2026-12-25 (`ICR-241`, `ICR-37` & `ICR-38`): CONVERGED & ENCODED.** Shared primitives live in `@idcr/ui` (folder+barrel, semantic tokens, `cn()`, `interface` props, pointer-aware hit targets). In `apps/web`, `form.tsx`, `content/`, and `dropdown/` were deleted; `LoadingSpinner`, `toast`, and `toaster` moved to folder+barrel; `Divider` vertical collapse was fixed; `@headlessui/react`, `@heroicons/react`, `sonner`, and orphaned `@radix-ui/react-slot` were retired; raw palette classes are banned by `apps/web/src/design-tokens.test.ts`; and the chosen canon is encoded in `CLAUDE.md` (`ICR-38`).

---

## 10. Candidates to standardize (encode in harness memory)

> **Status 2026-12-25 (`ICR-38`): ENCODED IN `CLAUDE.md`.** All items below are now encoded under `CLAUDE.md` (`## Code Conventions` and `### Content & data paths`), including the discriminated-union failure-return pattern (`LikesOutcome` in `apps/web/src/service/like.service.ts`), the pluggable factory+adapter+`interface`+env-switch pattern (`apps/web/src/service/mailing.service.ts`), fetch-in-page, RSC `'use client'` leaf boundary, locale-layout chrome ownership, `useSyncExternalStore`, `@lib/metadata`/`@lib/sermonMetadata` builders, and naming suffix / prop conventions.

Promote these — they're already consistent and worth enforcing on new code:

1. ✅ Fetch-in-page, render-in-component; components receive `content`/`posts` props and never fetch.
2. ✅ RSC-by-default; `'use client'` only for a hook/browser API; push the boundary to the leaf.
3. ✅ Content getter skeleton (`apps/web/lib/content/`): `requireContentDb()` + `COLLECTIONS` (`@idcr/content`) + `get*(name, locale, isDraftMode=false)` + `createCachedReader()` (`SITE_CONTENT_CACHE_TAG = "site-content"`).
4. ✅ SEO via `lib/metadata.ts` builders; no inline metadata in pages; hreflang via `buildLocaleAlternates`. _(Watch the §5.2 inline-metadata regression.)_
5. ✅ Locale layout owns `<html>`/`<body>`/providers/chrome; root layout renders no `<html>`/`<body>` (mounting only `ThemeHeadBridge` for `__next_error__` pre-paint theme); chrome fetched once in the layout.
6. ✅ Mailing-style factory+adapter+`interface`+env-switch for any pluggable integration.
7. ✅ `useSyncExternalStore` for SSR-safe browser-value reads (no hydration flash).
8. ✅ `cn()` for _all_ class composition; framer-motion scroll-reveal with `viewport={{ once: true }}` + `delay: index*0.1`. _(Reconcile the §3.5 delay drift + verify `animate-in` renders under Tailwind v4.)_
9. ✅ Naming: PascalCase components, dash dirs, `handle*`/`on*`, `is/has` booleans, `get*`/`*.service`/`*.adapter`/`*Variants` suffixes, `Readonly<>` page props.
10. ✅ `useActionState` (never `useFormState`) + `isPending` spinner for forms.
11. ✅ **Design system first (ratified ICR-244):** use `@idcr/ui` primitives and semantic tokens first; add missing reusable primitives to `packages/ui` (with a Changeset and `/design-system` catalog entry), never build local duplicates; keep app-local components to domain/feature compositions (`design-system.md` §4); derive non-CSS colors/fonts from `BRAND_COLORS` / `BRAND_DARK_COLORS` / `BRAND_FONTS` / `hexToRgba`; guardrails enforced by `pnpm verify:design-system` (§11).

## 11. Resolve before standardizing (don't let the harness copy these)

> **Status 2026-12-25:** per-item status + owning ticket appended in **bold** below. ⚪ = the code the item referred to was removed.

1. 🔴 Pick **one** half of the shadcn/hand-rolled seam (§9) and converge file layout, variants, color tokens, `type`-vs-`interface`. — **✅ DONE · `ICR-241`, `ICR-37` & `ICR-38`**
2. 🔴 Make Zod real at the three boundaries (contact action, `/api/subscribe`, `/api/likes`); HTML-escape email template inputs. — **✅ DONE · `ICR-33`** (Zod guards all three public boundaries; `template-engine.ts` HTML-escapes plain-text placeholders by default)
3. 🔴 Add `Promise.all` to the parallelizable page/layout getters. — **🟡 LIVE OBSERVATION (no active ticket; `ICR-31` / `ICR-42` canceled)** — pages/layout still sequential
4. 🔴 `notFound()` for missing blog posts; add `error.tsx` + `loading.tsx`/`<Suspense>`. — **✅ DONE · `ICR-32`** (`error.tsx`/`global-error.tsx` + `[locale]/loading.tsx` + `notFound()` across `blog/[slug]`, `predicas/[slug]`, `[topic]`, and `who-is-jesus`, paired with the pre-Suspense `assertLocaleRouteExists` guard in `[locale]/layout.tsx` via `src/proxy.ts`'s `x-idcr-pathname` header)
5. 🔴 Unify the error-handling contracts (§6.4). — **🟡 LIVE OBSERVATION (no active ticket)** — `like.service.ts` returns `LikesOutcome` (codified in `CLAUDE.md` via `ICR-38`); `contact.service.ts` still throws
6. 🔴 Standardize the route-handler skeleton (`NextRequest` + `NextResponse.json` + `try/catch` + Zod). — **🟡 PARTIAL / LIVE OBSERVATION (no active unification ticket)** — `/api/subscribe` response typed (`ICR-152`), `/api/likes` Zod-validated (`ICR-33`); 6 live routes still mix `NextRequest`/`Request` and `NextResponse.json`/`Response`
7. 🔴 Promote `component-resolver` to a typed const-map; handle unknown `__typename` loudly. — **⚪ MOOT · `ICR-20` (Backlog)** (resolver deleted; future Landing Page resolver)
8. 🔴 Single source of truth for locales (`routing.ts` vs `i18n/config.ts` duplicate the list). — **✅ DONE in `apps/web` · `ICR-30`** (`i18n/routing.ts`, `i18n/config.ts`, and `service/broadcast/types.ts` all derive `LOCALES` / `DEFAULT_LOCALE` from `@idcr/content`)
9. 🔴 Delete dead code: `src/utils/classNames.ts`; the Pages-Router `next/router` import in `format-date/FormatDate.tsx`; the commented-out `KeywordTags` render; fix `Content.tsx`'s unguarded `${className}`. — **✅ DONE · `ICR-30`** (`next/router`/`FormatDate` + `SubscribeForm` removed earlier; `Content.tsx` deleted in `ICR-37`; `classNames.ts`, `KeywordTags.tsx`, `constants.ts`, and unused `react-hook-form`/`@hookform/resolvers` removed in `ICR-30`)
10. 🔴 Centralize magic strings (section machine-names, remaining literals) into constants. — **✅ RESOLVED (DB & shared constants) · `ICR-153`** (`getWebsiteDb(client)`, `COLLECTIONS`, and `SITE_CONTENT_CACHE_TAG` are centralized; no active ticket for remaining local machine-name literals)

---

## Appendix — quick reference

| Concern               | Convention                                        | Where it lives                             |
| --------------------- | ------------------------------------------------- | ------------------------------------------ |
| Class merge           | `cn(base, className)`                             | `@idcr/ui` (`packages/ui/src/cn.ts`)       |
| Data fetch            | `get*(name, locale, isDraftMode)` in pages        | `lib/content/get*.ts`                      |
| Cache                 | tag `"site-content"`, on-demand `revalidateTag`   | `lib/content/cache.ts`, `api/revalidate`   |
| Draft mode            | `shouldUseDraftMode()`                            | `lib/content/draft-mode.ts`                |
| Rich text             | TipTap JSON → React                               | `lib/content/rich-text/*`, `@idcr/content` |
| SEO                   | `buildPageMetadata` / `buildArticleMetadata`      | `lib/metadata.ts`                          |
| i18n locale           | `setRequestLocale(locale)` per page; `routing.ts` | `src/i18n/*`                               |
| Forms                 | `useActionState` + Server Action                  | `features/contact-form/*`                  |
| Pluggable integration | factory + adapter + `interface` + env switch      | `service/mailing/*`                        |
| SSR-safe browser read | `useSyncExternalStore`                            | `ShareButton`, `ConsentBanner`             |
| Component layout      | `feature-name/Component.tsx` + `index.ts`         | `src/components/**`                        |

> _This is an observed snapshot (2026-06-22), validated 2026-12-25. The §10 convention baseline is now encoded in `CLAUDE.md` (`ICR-38`); see the [Validation status](#validation-status--ticket-map-2026-12-25) section for what has landed vs. remaining live observations and open tickets. All paths are under `apps/web/` post-migration._
