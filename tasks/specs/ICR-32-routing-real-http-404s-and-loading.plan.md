# ICR-32 — Implementation Plan

Follows [`ICR-32-routing-real-http-404s-and-loading.md`](./ICR-32-routing-real-http-404s-and-loading.md).

## Checkpoint 1 — Real HTTP 404s on missing blog/sermon/topic/stub routes, sitemap omission, and blocking metadata config

**Files touched:**

- `apps/web/src/app/[locale]/blog/[slug]/page.tsx`
- `apps/web/src/app/[locale]/blog/[slug]/page.test.tsx` (new)
- `apps/web/src/app/[locale]/predicas/[slug]/page.tsx`
- `apps/web/src/app/[locale]/predicas/[slug]/page.test.tsx` (new)
- `apps/web/src/app/[locale]/[topic]/page.tsx`
- `apps/web/src/app/[locale]/[topic]/page.test.tsx` (new)
- `apps/web/src/app/[locale]/who-is-jesus/page.tsx`
- `apps/web/src/app/[locale]/who-is-jesus/page.test.tsx` (new)
- `apps/web/src/app/sitemap.ts`
- `apps/web/src/app/sitemap.test.ts`
- `apps/web/src/components/shared/json-ld/JsonLd.test.tsx`
- `apps/web/next.config.ts`

**Steps:**

1. Write/update unit tests first (TDD, mirroring `apps/web/src/app/[locale]/page.test.tsx` with `vi.hoisted` and `notFound` throwing `new Error("NEXT_NOT_FOUND")`):
   - `blog/[slug]/page.test.tsx`: assert missing post in `es-AR` and `en-US` calls `notFound()` in both `PostDetailsPage` (with zero secondary fetches) and `generateMetadata`; assert existing post renders and calls `buildArticleMetadata`.
   - `predicas/[slug]/page.test.tsx`: assert missing sermon in `es-AR` and `en-US` calls `notFound()` in both `SermonDetailsPage` (with zero secondary fetches) and `generateMetadata`; assert existing sermon renders and calls `buildSermonMetadata`.
   - `[topic]/page.test.tsx`: assert missing topic in `es-AR` and `en-US` calls `notFound()` in both `generateMetadata` and `TopicPage`; assert existing topic renders and builds metadata.
   - `who-is-jesus/page.test.tsx`: assert both `WhoIsJesusPage()` and `generateMetadata()` call `notFound()` synchronously with zero calls to `buildPageMetadata` or `getTranslations`.
   - `sitemap.test.ts`: assert `/who-is-jesus` is absent from all emitted URLs and `alternates.languages` while the 5 active static pages remain present.
   - `JsonLd.test.tsx`: update `nestedRoutePages` to the 7 active nested routes with a comment referencing `ICR-24`.
2. Update `blog/[slug]/page.tsx`, `predicas/[slug]/page.tsx`, `[topic]/page.tsx` (`generateMetadata`), `who-is-jesus/page.tsx`, `sitemap.ts` (remove `"who-is-jesus"` with `ICR-24` comment), and `apps/web/next.config.ts` (add `htmlLimitedBots: /.*/` with inline rationale).

**Verification:**

- `pnpm --filter @idcr/web exec vitest run src/app/[locale]/blog/[slug]/page.test.tsx src/app/[locale]/predicas/[slug]/page.test.tsx src/app/[locale]/[topic]/page.test.tsx src/app/[locale]/who-is-jesus/page.test.tsx src/app/sitemap.test.ts src/components/shared/json-ld/JsonLd.test.tsx`
- `pnpm type-check`
- `pnpm lint`

**Commit:** `fix(ICR-32): return real HTTP 404s for missing posts, sermons, topics, and who-is-jesus`

---

## Checkpoint 2 — Locale loading boundary (`apps/web/src/app/[locale]/loading.tsx`)

**Files touched:**

- `apps/web/src/app/[locale]/loading.tsx` (new)
- `apps/web/src/app/[locale]/loading.test.tsx` (new)

**Steps:**

1. Write `apps/web/src/app/[locale]/loading.test.tsx`:
   - Test `Loading` for both `es-AR` (`Cargando...`) and `en-US` (`Loading...`), asserting a `<main>` landmark, inner `role="status"` + `aria-busy="true"` + `data-slot="page-loading"`, `sr-only` translated label, and decorative `@idcr/ui` `Skeleton` blocks (`[data-slot="skeleton"][aria-hidden="true"]`).
   - Add a config regression guard asserting `apps/web/next.config.ts` configures `htmlLimitedBots: /.*/` so `[locale]/loading.tsx` cannot silently turn dynamic `notFound()` routes back into HTTP `200` responses.
2. Implement `apps/web/src/app/[locale]/loading.tsx` as an async RSC using `Container` and `Skeleton` from `@idcr/ui`, `getTranslations("status")` (`t("sr-loading")`), and semantic tokens only (`min-h-screen bg-background pt-32 pb-20`).

**Verification:**

- `pnpm --filter @idcr/web exec vitest run src/app/[locale]/loading.test.tsx src/design-tokens.test.ts`
- `pnpm type-check`
- `pnpm lint`

**Commit:** `fix(ICR-32): add locale loading boundary using design-system skeleton tokens`

---

## Checkpoint 3 — Playwright E2E tests for real HTTP 404s and sitemap omission

**Files touched:**

- `apps/web/e2e/public/routing-404.spec.ts` (new)

**Steps:**

1. Author `apps/web/e2e/public/routing-404.spec.ts` (matching `e2ePublic` in `apps/web/playwright.config.ts`, targeting `BASE_URL`):
   - For both `es-AR` and `en-US`, verify browser navigation (`page.goto`) and direct HTTP `request.get` return HTTP `404`, render the localized not-found `<h1>` (`Página no encontrada | 404` / `Page not found | 404`), and never render `Post not found`, `Sermon not found`, or `WhoIsJesusPage` on:
     - `/<locale>/blog/nonexistent-post-icr-32`
     - `/<locale>/predicas/nonexistent-sermon-icr-32`
     - `/<locale>/who-is-jesus`
     - `/<locale>/no-such-page` (`[topic]` regression guard)
   - Verify `GET /sitemap.xml` returns HTTP `200` and does not contain `who-is-jesus`.

**Verification:**

- `pnpm --filter @idcr/web exec playwright test --list e2e/public/routing-404.spec.ts`
- `pnpm type-check`
- `pnpm lint`

**Commit:** `test(ICR-32): add e2e coverage for 404 routing status codes and sitemap omission`

---

## Checkpoint 4 — Docs refresh, changeset, lesson record, and full local verification

**Files touched:**

- `docs/architecture/code-patterns-and-conventions.md`
- `docs/architecture/seo-and-metadata.md`
- `docs/architecture/architecture.md`
- `docs/product/ai-era-strategy.md`
- `.changeset/icr-32-routing-real-404s-and-loading.md` (new)
- `<mainRepoRoot>/tasks/lessons.md` (gitignored — never committed)

**Steps:**

1. Update the four docs listed in `## Documents to update` so none remain stale.
2. Add `.changeset/icr-32-routing-real-404s-and-loading.md` bumping `@idcr/web` (`patch`).
3. Append the lesson learned (Next.js 16 `loading.tsx` + streaming metadata turns async `notFound()` into HTTP `200` unless `htmlLimitedBots: /.*/` + `generateMetadata` `notFound()` are paired; or record any additional implementation lesson) to `<mainRepoRoot>/tasks/lessons.md` (gitignored — verify `git status` does not stage it).
4. Run the full local verification stack before entering the first gate.

**Verification:**

- `pnpm format:check`
- `pnpm type-check`
- `pnpm lint`
- `pnpm test:local`
- `pnpm build:local`

**Commit:** `docs(ICR-32): update routing docs and add web patch changeset`
