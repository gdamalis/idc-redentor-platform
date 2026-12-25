# CLAUDE.md — idc-redentor-platform

## Project Overview

**Iglesia de Cristo Redentor (IDC Redentor)** is the official bilingual (es-AR / en-US) website of the church: informational pages, a blog, community/values content (the Creed/Credo), a worship-service "come meet us" page with map + service times, a newsletter signup, and a contact form. It is the **first custom website** for the community — modern, fast, easy for non-technical editors to maintain, and welcoming to members and visitors.

The **public website** (`apps/web`) is a **content-managed informational site**, not an app: it has **no authentication, no RBAC, no payments, and no in-product AI**. Almost all content is stored in **MongoDB** (`website*` collections, validated by `@idcr/content`), with TipTap rich text and **Vercel Blob** public media, authored through the **Ministry Admin Panel** (`apps/admin`) and rendered in React Server Components via `@lib/content/*`. The only stateful reader feature is an anonymous **"like"** — slug-keyed via `/api/likes`, and shared by **blog posts and sermons**.

> **Admin exception:** the separate internal **Ministry Admin Panel** (`apps/admin`) _is_ an authenticated app — Firebase Auth + RBAC + congregant data + content/media authoring — and is deliberately **in scope**. The no-auth boundary above governs `apps/web` only. See `tasks/specs/admin-platform-brief.md` and `docs/product/scope-and-boundaries.md` § "Two products in this repo".

**Versioning**: independent per-app via Changesets — `@idcr/web` (`apps/web/package.json`) + `@idcr/admin` (`apps/admin/package.json`); root frozen. See `docs/architecture/versioning.md`. | **Node**: 22.14.0 (`.nvmrc`) | **Package Manager**: pnpm | **Host**: Vercel (per-PR previews; `main` → staging; production only through batched releases — `docs/architecture/deployments.md`)

> **Monorepo layout:** this repo is a **pnpm + Turborepo workspace**. The public website lives under **`apps/web/`** and the Ministry Admin Panel under **`apps/admin/`** — every unqualified app path in this doc (`src/`, `lib/`, `public/`, `config/`, `next.config.ts`, `tsconfig.json`, …) is **under `apps/web/`** unless stated otherwise. The repo root holds the workspace files (`pnpm-workspace.yaml`, `turbo.json`, root `package.json` with Turbo-proxy scripts + `pnpm.overrides`), the `.claude/` harness, `docs/`, and `tasks/`. Shared workspace packages include **`packages/config`** (`@idcr/config`: base tsconfig/eslint/postcss/prettier), **`packages/ui`** (`@idcr/ui`: shared UI primitives — `Button`, `Input`, `Textarea`, `Label`, `Checkbox`, `Select`, `Field`, `Dialog`, `ConfirmDialog`, `DropdownMenu`, `ActionMenu`, `Card`, `Table`, `Notice`, `Badge`, `Avatar`, `Tabs`, `Pagination`, `SegmentedToggle`, `Sidebar`, `Typography`, `Toast`/`Toaster`/`useToast`, `Spinner`, `Container`, `Divider`, `SectionHeader`, `PageHeader`, `EmptyState`, `Skeleton`, `Tooltip` — plus `cn()`, `LOGO` path constants, `BRAND_COLORS`/`BRAND_DARK_COLORS`/`BRAND_FONTS`/`hexToRgba`, `tokens.css`, the shared `base.css`, the font definitions (`@idcr/ui/fonts`) and `ThemeProvider`/`ThemeToggle` (`@idcr/ui/theme`)), and **`packages/content`** (`@idcr/content`: MongoDB collection names, Zod schemas, TipTap rich-text spec/validation, natural keys, and signed preview link helpers) — see `docs/architecture/monorepo-packages.md`. Run commands at root (they proxy through Turbo across the workspace) or scope with `pnpm --filter @idcr/web <task>` / `pnpm --filter @idcr/admin <task>`. Vercel builds the website with **Root Directory = `apps/web`** and the admin app with **Root Directory = `apps/admin`**.

## Commands

> Run everything with **pnpm**. Note `type-check` is **hyphenated** (unlike some sibling projects' `typecheck`). The verifier and QA agents call `pnpm type-check`.

| Command                                | Purpose                                                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`                             | Dev server (Turbopack)                                                                                                                     |
| `pnpm build`                           | Production build                                                                                                                           |
| `ANALYZE=true pnpm build`              | Production build plus the Turbopack bundle analyzer report in `apps/web/.next/diagnostics/analyze/` (`docs/architecture/bundle-size.md`)   |
| `pnpm --filter @idcr/web bundle:stats` | First-load JS per route (raw + gzip) from the last build; `--compare <before.json>` diffs two runs                                         |
| `pnpm start`                           | Serve the production build                                                                                                                 |
| `pnpm lint`                            | ESLint across workspace packages (`turbo run lint`), `.claude/scripts/**/*.mjs` (`lint:claude-scripts`), and Prettier (`format:check`)     |
| `pnpm type-check`                      | TypeScript check (`tsc --noEmit`)                                                                                                          |
| `pnpm test`                            | Vitest, single run (`vitest run`)                                                                                                          |
| `pnpm test:watch`                      | Vitest in watch mode                                                                                                                       |
| `pnpm e2e`                             | Playwright (`playwright test`) against a preview — config present, no per-ticket specs yet                                                 |
| `pnpm design-system:check`             | Catalog screenshots + axe in the pinned Playwright Docker image; needs Docker and a prior web build; also the end of `pnpm build:local`    |
| `pnpm design-system:update`            | Regenerate the catalog screenshot baselines in the same image (commit the changed PNGs)                                                    |
| `pnpm verify:design-system`            | Design-system local guardrails (`verify-artifacts.mjs` + cross-tree Vitest token/primitive/PostCSS checks); also part of `pnpm test:local` |
| `pnpm predica:smoke`                   | Smoke-check the /predica harness scripts (PDF + featured image + TipTap ingest payload builder) against the committed fixture              |
| `pnpm format`                          | Prettier write                                                                                                                             |
| `pnpm format:check`                    | Prettier check                                                                                                                             |
| `pnpm prepare`                         | Husky install (runs automatically on `pnpm install`)                                                                                       |

## graphify (query the graph before you read)

This repo is indexed into a **knowledge graph** at `graphify-out/graph.json` (built by the
[`graphify`](https://github.com/sponsors/safishamsi) CLI; ~1.7k nodes covering `src/`, `lib/`,
`docs/`, and the harness). Querying it answers "how does X work / what calls Y / trace Z" from a
pre-built index — **far cheaper and faster than scanning the tree with Read/Grep/Glob.**

**The rule — every session, not just `/work`:** before you Read/Grep/Glob to answer a _codebase_
question, if `graphify-out/graph.json` exists, **query the graph first**, then fall back to
Read/Grep only for what the graph didn't cover. Say which findings came from graphify vs grep.

```bash
graphify query "trace the /api/contact request flow"      # BFS context for a question (default)
graphify explain "getSection()"                           # one symbol + its neighbours WITH direction
                                                          #   (`<-- page.tsx [imports]` = its dependents)
graphify path "requireContentDb()" "ContactForm()"        # shortest dependency path between two nodes
```

Match code symbols by their node label **including `()`** (e.g. `getSection()`). `graphify affected "X"`
(blast-radius) needs a **directed** graph; this repo's graph is currently undirected, so use `explain`
for "what depends on this". To enable `affected`, rebuild once with `/graphify --directed`.

- **Confirm negatives.** A "not found" from the graph may mean stale, not absent — Grep to confirm
  before acting on it (e.g. before deleting a "no callers" symbol).
- **Freshness.** The git **post-commit hook** keeps the shared graph (in the main checkout,
  which the graph tracks) in sync on every commit — AST, no LLM, free, and resolved via the
  common git dir so it works from `/work` worktrees too. A worktree's feature code enters the
  graph when it merges to main. For uncommitted edits or _doc/content_ (semantic) changes, run
  `graphify update .` (also folds in `graphify-out/memory/` Q&A from `graphify save-result`).
- **Bootstrap.** `graphify-out/` is **gitignored** (per-machine). On a fresh clone it won't exist
  yet — run `/graphify` once (or `graphify extract .`) to build it; until then, agents fall back to
  Read/Grep automatically.
- This mirrors the `yoke:explorer` agent's fallback rules so ad-hoc sessions and the `/yoke:work`
  harness navigate the codebase the same way. See `docs/architecture/graphify.md` and `docs/architecture/agent-harness.md` (§ graphify).

## Architecture

See `docs/architecture/architecture.md` for the full picture. The short version:

### App Router locale groups

```
src/app/
├── [locale]/                 # es-AR | en-US locale segment
│   ├── page.tsx              # Home
│   ├── who-is-jesus/         # ¿Quién es Jesús?
│   ├── community/            # Mission, values, the Creed/Credo
│   ├── come-meet-us/         # Worship service time + address + map
│   ├── blog/[slug]/          # Blog index + article pages
│   ├── predicas/[slug]/      # Sermon archive + detail pages
│   └── [topic]/              # Church info topic pages (e.g. privacy)
└── api/                      # Route handlers (no auth)
    ├── likes/                # GET/POST blog + sermon likes (MongoDB)
    ├── cron/                 # GET likes-retention: daily prune of stale visitor ids (Bearer CRON_SECRET, vercel.json)
    ├── subscribe/            # POST → Resend newsletter (per-locale audience)
    ├── revalidate/           # POST → revalidateTag("site-content") + optional broadcast
    └── preview/              # GET signed Draft Mode entry; POST /api/preview/exit
```

There are **no route groups** (`(public)` / `(admin)`) — every page is public and lives directly under `[locale]/`. The contact form is a **Server Action** (`src/components/features/contact-form/contactFormAction.ts`), not an API route.

### Content & data paths

```
Authoring: apps/admin → WEBSITE_MONGODB_URI (website* DB) + Vercel Blob (BLOB_READ_WRITE_TOKEN)
                      → POST <web>/api/revalidate (WEBSITE_REVALIDATE_SECRET)
                      → GET apps/admin/src/app/api/content/pdf-worker (CRON_SECRET)

Reads:     MongoDB (website*) → apps/web/lib/content/* (@lib/content/* + @idcr/content) → RSC pages/layout
Writes:    MongoDB (website*) → src/service/database.service.ts → likes / contact / broadcast_log
```

- **Content reads (`apps/web/lib/content/`)**: every content collection (`sections`, `belief_collections`, `event_banners`, `posts`, `sermons`, `bible_verses`, `authors`, `topics`, `seo_entries`, `globals`, `media`) lives in the `website*` MongoDB database (`website` prod, `website-staging` staging, etc.) using the schemas and collection constants in **`packages/content/` (`@idcr/content`)**. Getters acquire the DB via `requireContentDb()`, resolve draft vs. published snapshots and `es-AR`/`en-US` localized fields, render TipTap rich text via `apps/web/lib/content/rich-text/`, and resolve public media URLs served from **Vercel Blob** (`*.public.blob.vercel-storage.com`). Published reads are wrapped with `createCachedReader()` (`React.cache` + `unstable_cache` tagged `"site-content"`); draft reads use `React.cache` only and bypass `unstable_cache`.
- **Content authoring (`apps/admin`)**: editors author entries, manage the Media Library (Vercel Blob public store — `BLOB_READ_WRITE_TOKEN` lives on `apps/admin` **only**; `apps/web` holds zero `BLOB_*` vars), and publish from the Ministry Admin Panel. Sermon PDF rebuilds run in `apps/admin/src/app/api/content/pdf-worker/` (processing `content_pdf_jobs` in `website*`). Full platform architecture documentation lives in Linear project documents.
- **Public writes (`apps/web`)**: `src/service/database.service.ts` shares the cached MongoDB client against the same `website*` DB for `likes` (blog + sermon likes), `contact` (saved contact messages), and `broadcast_log` (newsletter publish broadcast dedupe). See `docs/architecture/likes-and-mongodb.md`.

### i18n (next-intl)

- Default locale **`es-AR`**, secondary **`en-US`** (`src/i18n/config.ts`, `routing.ts`, `request.ts`).
- UI strings live in `public/locales/{es-AR,en-US}.json` — every user-facing string must exist in **both** files.
- Middleware is in **`src/proxy.ts`** (it exports `proxy`, not `middleware`); the matcher excludes `_next` / `_vercel` / `api` / `trpc` / `monitoring` / `design-system` and bypasses static asset extensions.
- `buildLocaleAlternates()` in `src/i18n/config.ts` produces the hreflang alternates used by `lib/metadata.ts`. See `docs/architecture/i18n.md`.

### Email & newsletter

- **Transactional email** uses an adapter pattern: `src/service/mailing.service.ts` selects `src/service/mailing/{sendgrid,resend}.adapter.ts` by the `MAIL_PROVIDER` env var. HTML bodies come from `src/templates/`.
- **Newsletter** is **Resend** — contacts added to a **per-locale audience** via `/api/subscribe` → `src/service/subscribe.service.ts` → `resendAudience.ts` (client helper `src/service/subscribe.ts`).
- See `docs/architecture/forms-and-email.md` for the contact + subscribe flows and the spam/PII discipline.

### Revalidation & signed Draft Mode preview

- `POST /api/revalidate` requires header `x-vercel-reval-key` to equal `WEBSITE_REVALIDATE_SECRET`, calls `revalidateSiteContent()` (`revalidateTag("site-content", { expire: 0 })`), and (when `CONTENT_PUBLISH_EMAILS === "true"` and `body.notify === true` for `post`/`sermon`) runs an isolated per-locale subscriber broadcast. Called by `apps/admin` on publish.
- Signed Draft Mode preview: `apps/admin` mints a short-lived HMAC-SHA256 preview URL (`CONTENT_PREVIEW_SECRET`) pointing at `apps/web`'s `GET /api/preview`, which verifies the signature/expiry/path and enables Next.js Draft Mode (`POST /api/preview/exit` disables it). `lib/content/draft-mode.ts#shouldUseDraftMode()` returns `true` when Draft Mode is enabled or in always-draft environments (`NODE_ENV=development`, `VERCEL_ENV=preview`, staging).

### Security / CSP

- `config/headers.js` (via `config/securityHeaders.js`) sets HSTS, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options`, `Referrer-Policy`, and a hardened CSP with `frame-ancestors 'self'`, `default-src 'self'`, `frame-src 'self' https://www.google.com` (Google Maps embed), `style-src 'self' 'unsafe-inline'`, `font-src 'self'`, `object-src 'none'`, `base-uri 'self'`, and `form-action 'self'`, alongside allowlists for GTM/GA, Vercel scripts, Vercel Blob public media (`*.public.blob.vercel-storage.com` in `img-src` and `media-src`), and `images.unsplash.com`. Production stays strictly unchanged (fail-closed when `VERCEL_ENV` is `"production"`, unset, or unrecognized); only preview/dev (`VERCEL_ENV=preview` or `NODE_ENV=development`) appends the official Vercel Toolbar allowlist (`https://vercel.live`, `wss://ws-us3.pusher.com`, `https://assets.vercel.com`, `https://vercel.com`, `blob:`) to `script-src`, `style-src`, `font-src`, `connect-src`, `frame-src`, and `img-src`. `next.config.ts` mirrors the image hosts in `images.remotePatterns`. Treat `config/headers.js`, `config/securityHeaders.js`, and the CSP as a security-sensitive surface.

### Path aliases

`@src/*` → `src/*` · `@lib/*` → `lib/*` · `@public/*` → `public/*` · `@icons/*` → `public/assets/svg/*` (from `tsconfig.json`).

## Code Conventions

Distilled from `.cursorrules` (which `AGENTS.md` supersedes). Apply these by default:

- **TypeScript everywhere, strict mode.** Functional/declarative style, DRY, early returns. Structure files as: exports → subcomponents → helpers → types.
- **Functional-first — avoid classes.** Strongly prefer pure functions, plain objects, modules, and closures over classes. Model failures/outcomes as **return values** — a discriminated-union result (e.g. `{ ok: true; … } | { ok: false; reason: … }`, per `LikesOutcome` in `apps/web/src/service/like.service.ts`) or `null`/`boolean` — never by throwing custom `Error` subclasses for control flow. For pluggable integrations, use the factory + adapter + `interface` + env-switch pattern (per `apps/web/src/service/mailing.service.ts`). Do **not** introduce `class` declarations unless a scenario genuinely requires it (e.g. instantiating an unavoidable third-party SDK such as `new Resend()`); isolate any such case and call it out in review. Repo-wide default for every session/agent.
- **Prefer `interface` over `type`** for object shapes. **Avoid enums — use const maps.** Use the **`satisfies`** operator for type validation.
- **Prefer nullish coalescing (`??`) over logical or (`||`)**.
- **RSC-first**: RSC-by-default — add `'use client'` only when a component needs a React hook or browser API (i18n alone on the server is not a reason), pushing the client boundary to the leaf. Use error boundaries and Suspense for async work.
- **Fetch-in-page, render-in-component:** RSC pages (and the locale layout for shared chrome) fetch content via `@lib/content/*` getters and pass typed props (`content`, `posts`, `sermons`) down; presentational components never fetch CMS content.
- **Locale layout owns `<html>`/`<body>`, providers, and chrome:** `apps/web/src/app/[locale]/layout.tsx` renders `<html>`/`<body>`, fonts, providers (`ThemeProvider`, `NextIntlClientProvider`), GTM/consent/analytics, and site chrome (nav, footer, subscribe banner) fetched once; `apps/web/src/app/layout.tsx` stays bare (no `<html>`/`<body>`, mounting only `ThemeHeadBridge` + `{children}`).
- **SSR-safe browser-only reads via `useSyncExternalStore`:** use `useSyncExternalStore` with an explicit server snapshot (e.g. `apps/web/src/hooks/use-consent-preference.ts`, `apps/web/src/components/features/blog-post-details/ShareButton.tsx`) whenever client code reads browser-only APIs (`localStorage`, `navigator.share`), preventing hydration mismatches.
- **SEO metadata via builders:** construct page, article, and sermon metadata and JSON-LD through `@lib/metadata` (`buildPageMetadata`, `buildArticleMetadata`, `buildBreadcrumbJsonLd`, etc.) and `@lib/sermonMetadata` (`buildSermonMetadata`, `buildSermonJsonLd`) with hreflang alternates from `buildLocaleAlternates()`; avoid ad-hoc inline `Metadata` objects in pages.
- **Always `await`** Next.js runtime APIs: `cookies()`, `headers()`, `draftMode()`, `props.params`, `props.searchParams`.
- Forms use `useActionState` (not the deprecated `useFormState`) and the enhanced `useFormStatus`. Minimize client state.
- **Naming**: auxiliary-verb booleans (`isLoading`, `hasError`); `handle*` event handlers and `on*` callback props; **lowercase-dash directories**; **named exports** for components; `get*` (`get*.ts`) for content getters in `apps/web/lib/content/`, `*.service.ts`, `*.adapter.ts`, `*.template.ts`, and `*Variants` for CVA helpers; `Readonly<>` for page/metadata props.
- **UI — Design system first:** build UI with `@idcr/ui` primitives and semantic tokens first (Radix UI + Lucide + Framer Motion only via `@src/components/ui/motion`, LazyMotion + `m`, Tailwind CSS v4, classes composed with `cn()` from `@idcr/ui`). When a reusable primitive is missing, add it to `packages/ui` (with a Changeset and a `/design-system` catalog entry) — never build a local duplicate under `apps/*/src/components/ui/`. App-local components are for domain or feature compositions only (`docs/architecture/design-system.md` §4). Non-CSS surfaces (emails, PDFs, manifests, `themeColor`, offline HTML, featured cards) must derive colors and fonts from `BRAND_COLORS` / `BRAND_DARK_COLORS` / `BRAND_FONTS` / `hexToRgba` — zero raw color literals. Genuine media-overlay or brand-mark color exceptions require an inline `ds-allow: <category> — <reason>` comment. Validate external input with **Zod** at boundaries.
- **Default site language is `es-AR`**, secondary `en-US`.
- **Commits**: Conventional Commits (`feat`, `fix`, `chore`, `refactor`, `perf`, `docs`, `test`, `ci`), header ≤ 100 chars. Releases use **Changesets** (independent per-app) — the bump comes from a `.changeset/*.md` file, not the commit type. See `docs/architecture/versioning.md` + `docs/architecture/contributing.md`.

## Session naming (ticket-aware)

Sessions are named after the active Linear ticket automatically.

- **The naming is automatic; you don't (and can't) run `/rename` yourself.** The yoke plugin's `session-namer` hook derives the ticket from the git branch (`<type>/ICR-N-<slug>`) or worktree dir (`.claude/worktrees/ICR-N`) and sets the session title via the `sessionTitle` hook field on `SessionStart` and each `UserPromptSubmit`. Title = `ICR-N-<first ~4 kebab words of the slug>`. The prefix (`ICR`, plus the `IDCR` alias) comes from `yoke.config.json` → `project.ticketPrefix`.
- The hook is idempotent and backs off once the live name carries the ticket, so a manual `/rename` is respected.
- On `main` or any branch without an `ICR-N`, the hook stays silent.
- **Do NOT emit "run `/rename …`" suggestions or apologise for being unable to rename** — the hook already handles it.

## Testing

- **Vitest** (`vitest.config.ts`, jsdom): unit smoke tests for pure utilities (`src/utils/*`, `src/i18n/config#buildLocaleAlternates`, getter shape-mappers). Run `pnpm test` (single pass) or `pnpm test:watch`. No coverage thresholds — coverage is report-only.
- **Playwright** (`playwright.config.ts`): configured with four projects (`e2ePublic`, `e2eBlog`, `apiForms`, `apiLikes`) and no per-ticket specs yet — the `qa-runner` agent authors specs per-ticket. Pre-merge QA runs against the PR's **Vercel preview deployment** (`*.vercel.app`). **Never** against production.
- **Design-system catalog** (`/design-system`, ICR-251): screenshot, axe and production-guard tests in `apps/web/e2e/design-system/`, with their own config, run by `pnpm design-system:check` in a pinned Docker image (Docker required). Hidden (404) on production. Baselines change only through `pnpm design-system:update`. See `docs/architecture/design-system.md` §10.
- **Two apps, two staging targets.** `staging.idcredentor.org` serves **`apps/web` only**; the admin app has its own host, `staging.ministerio.idcredentor.org` (a separate Vercel project). Post-merge QA picks the right one(s) from the merged diff via `merge.postMergeQa.byPath` (`apps/admin` → `stagingAdmin`, `apps/web` → `staging`, `packages` → **both** — the shared workspace packages are compiled into both apps, so QA runs against every matched env). Aiming an `apps/admin` run at the website's staging host exercises none of the change and still reports PASS — see `docs/architecture/agent-harness.md` § QA environments.
- **QA database reads (ICR-223):** read staging/test records only through `YOKE_QA_DB_ENV=<env> sh -c 'cd apps/admin && exec node --import tsx scripts/qa-db-read.ts <read|count|aggregate> --db <name> --collection <c>'` with the target env pulled from `--project idc-redentor-admin` and shredded after — never use a locally registered write-capable Mongo MCP server. See `docs/architecture/qa-db-read.md`.
- **No Storybook.**
- After any change, evaluate whether a meaningful test is warranted; do not add tests for trivial boilerplate.

## Environment Variables

> **Source of truth: `apps/web/.env.example` + `src/types/environment.d.ts`.** `.env.example` is
> **current** — it carries every runtime variable below (it was brought up to date during ICR-114).
> An older version of this doc claimed it was incomplete and that several vars were "missing"; that
> is no longer true.

### Required (`apps/web`)

| Variable                       | Purpose                                                                                                                | In `.env.example`? |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | :----------------: |
| `NEXT_PUBLIC_BASE_URL`         | Canonical base URL for SEO/metadata. Set in Vercel, not committed                                                      |         ✅         |
| `MONGODB_URI`                  | MongoDB `website*` DB (path required) — content, likes, contact, broadcasts                                            |         ✅         |
| `WEBSITE_REVALIDATE_SECRET`    | `x-vercel-reval-key` for `POST /api/revalidate`                                                                        |         ✅         |
| `CONTENT_PREVIEW_SECRET`       | HMAC-SHA256 signing secret for `GET /api/preview` (must match `apps/admin`)                                            |         ✅         |
| `CRON_SECRET`                  | Bearer token Vercel sends to `GET /api/cron/likes-retention`; required in Production, the route returns 401 without it |         ✅         |
| `MAIL_PROVIDER`                | `sendgrid` or `resend` — selects the email adapter                                                                     |         ✅         |
| `CONTACT_FORM_RECIPIENT_EMAIL` | Where contact-form notifications are sent                                                                              |         ✅         |
| `FROM_EMAIL`                   | From address for transactional email                                                                                   |         ✅         |
| `RESEND_API_KEY`               | **Newsletter** (Resend contacts) + the `resend` mail adapter                                                           |         ✅         |
| `RESEND_AUDIENCE_ID_ES_AR`     | Newsletter audience for `es-AR`                                                                                        |         ✅         |
| `RESEND_AUDIENCE_ID_EN_US`     | Newsletter audience for `en-US`                                                                                        |         ✅         |

> `RESEND_AUDIENCE_ID` (no locale suffix) is a legacy single-audience fallback used only for the
> **default** locale when the per-locale var is unset (`src/service/resendAudience.ts`).
> `apps/admin` holds its own server-only content-platform variables in `apps/admin/.env.example`
> (`WEBSITE_MONGODB_URI`, `BLOB_READ_WRITE_TOKEN` — admin only, never on `apps/web`,
> `WEBSITE_REVALIDATE_URL`, `WEBSITE_REVALIDATE_SECRET`, `CONTENT_PREVIEW_SECRET`,
> `CRON_SECRET` for `GET /api/content/pdf-worker`, and `PREDICA_INGEST_TOKEN`).

### Conditionally required (by `MAIL_PROVIDER`)

| Variable           | Purpose                                                            | In `.env.example`? |
| ------------------ | ------------------------------------------------------------------ | :----------------: |
| `SENDGRID_API_KEY` | Required when `MAIL_PROVIDER=sendgrid`                             |         ✅         |
| `RESEND_API_KEY`   | Required when `MAIL_PROVIDER=resend` (also required by newsletter) |         ✅         |

### Optional / injected

| Variable                   | Purpose                                                                            |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `BROADCAST_POSTAL_ADDRESS` | CAN-SPAM postal address required before live newsletter broadcasts send            |
| `CONTENT_PUBLISH_EMAILS`   | Global publish-broadcast switch (`"true"` enables publish emails; off by default)  |
| `ENVIRONMENT_NAME`         | Free-form environment label (e.g. `local`)                                         |
| `VERCEL_ENV`               | Injected by Vercel (`production` \| `preview` \| `development`); drives draft mode |

> **Secret hygiene:** never paste real secret values into docs, commits, or PRs — reference variable **names** only. `.env*` files are gitignored.

## Task Workflow

The dev harness ships as the **yoke plugin** (Claude Code marketplace `DivineLab/divinelab-plugins`, enabled in `.claude/settings.json`) and runs an idea → merged → staging-verified pipeline against Linear. The generic commands, agents, and hooks (session-namer + graphify-hint) all live in the plugin; this repo carries only the **project facts** — `yoke.config.json` (canon-schema, validated by the plugin's `yoke:canon` skill) — plus the **`/predica` domain command, its `predica-*` agents, and `.claude/scripts/predica/`** (the local sermon pipeline; stays project-local). `yoke.config.json` is the single source of truth; `docs/architecture/agent-harness.md` is the full description.

### Where work lives

1. **Linear** — team **IdC Redentor** (key `ICR`) in the `divinelab` workspace (moved from Jira on 2026-11-14; issue numbers kept). Issues are `ICR-N` (the `IDCR` alias also resolves); acceptance criteria live in the issue description. Every tracker write goes through the yoke tracker script — never the Linear connector (the plugin refuses it).
2. **`tasks/specs/`** — local per-ticket artifacts written during a `/yoke:work` run.

### Harness commands (yoke plugin)

- `/yoke:pm` — intake / refine / groom a Linear issue against `docs/product/` (human-gated; never past Todo).
- `/yoke:work ICR-N` — the orchestrator: mandatory worktree + branch → explore → (conditional design gate) → plan → implement (TDD) ↔ verify → draft PR → preview QA → mark ready → detached post-PR review + CI loop. Owns exactly **two** status moves: Todo→In Progress and In Progress→In Review.
- `/yoke:qa ICR-N` — acceptance QA (staging by default; `--preview` targets the PR's Vercel preview). Report-only; posts the QA evidence as a Linear comment.
- `/yoke:verify` — `pnpm type-check` + `pnpm lint` + `pnpm test` (+ `pnpm build`) plus security checks.
- `/yoke:merge ICR-N` — **human-triggered** squash-merge → In Review→In Testing → post-merge **staging** QA. Never deploys prod, never sets Done.

### Artifacts per ticket

- **Spec:** `tasks/specs/ICR-N-<slug>.md` — requirements and design.
- **Plan:** `tasks/specs/ICR-N-<slug>.plan.md` — file paths, checkpoints, dependencies (plus the per-run `.state.json` for `/yoke:work` resume).

### The two human gates

In a project whose config says `autonomy: full`, the yoke charter replaces the gate rules in this file.

1. A conditional **design gate** inside `/yoke:work` (brainstorm + spec for non-trivial or sensitive work — the six sensitive areas `email-services`, `form-pii-spam`, `likes-mongo`, `env-secrets`, `csp-headers`, `i18n-messages` always gate).
2. The **merge** trigger — you say "merge"; `/yoke:merge` runs. Afterward **you** deploy prod and move the issue to **Done** (Done is human-only; no agent ever sets it).

### `/predica` (domain command — stays local)

`/predica` and its `predica-*` agents are the local sermon pipeline (recording → transcript → bilingual `sermon.json` → branded PDFs + featured image → a `"Para revisar"` **draft** sent to the Ministry Admin Panel via `/api/predica/*` using a narrow service token — production by default, staging with `--test` → a WhatsApp text), with human gates (transcript correction, Gate 0 existing-sermon check, and review/publish in Admin at Gate 2). It is draft-only + send-only, holds no DB URI or Blob key locally, and is **not** part of the yoke plugin. See `docs/architecture/predica-usage.md` and the `docs/architecture/predica-*` docs.

A human always merges the PR and closes the issue (transitions it to **Done**). Scratchpads live in `tasks/{todo.md,lessons.md}` (gitignored); specs in `tasks/specs/`.

## Rules that hold in every agent tool

This file is the one source of project rules for every agent tool (Claude Code, Antigravity, Cursor); `AGENTS.md` only points here. The rules below hold even in a tool where yoke's commands and guard do not run, and they are not approval gates, so full autonomy does not lift them.

- **Production** (`docs/architecture/deployments.md`): merging to `main` deploys staging only. Production changes in batched releases, cut whenever the owner decides and separate from ticket status, each shipping **both** apps from one commit.
  - Never deploy production, and never run `scripts/deploy-prod.sh` without `--preview`. Only the owner-approved release does that.
  - Never push to, delete or merge into the `production-hold` branch: a push there is a real production build that skips every gate.
- **Tracker:** never write to Linear through a connector. Tracker writes go through the yoke tracker script only. Workflow statuses: Backlog → Todo → In Progress → In Review → In Testing → Done.
- **Git:** Conventional Commits, header ≤ 100 chars, enforced by commitlint through husky. Branches `<type>/ICR-N-<slug>`; PR titles `<type>(ICR-N): description`, validated in CI by `amannn/action-semantic-pull-request`. Package versions come from `.changeset/*.md` files (`docs/architecture/versioning.md`) and are not production releases.

### Cloud and fresh-checkout setup (Cursor Cloud and similar)

- **Setup is just `pnpm install`** at the repo root (Node 22.14.0 + pnpm from root `package.json` via `corepack`). The `prepare` script runs husky automatically.
- **Per-app env files are not committed.** Before running either app: `cp apps/web/.env.example apps/web/.env.local` and `cp apps/admin/.env.example apps/admin/.env.local`. The examples ship with **blank** secret values.
- **Both apps default to port 3000.** Run the second with `PORT=3001 pnpm dev` (the script hard-codes `next dev --turbopack`, so `pnpm dev -- -p 3001` is mis-parsed by Next as a project dir). Scope with `pnpm --filter @idcr/web <task>` / `pnpm --filter @idcr/admin <task>`.
- **`apps/web` needs MongoDB credentials to render content pages.** With a blank `MONGODB_URI`, content routes fail to load data and `/api/likes` returns **HTTP 503** — expected without secrets, not a dev-env failure. Middleware/locale redirect, RSC execution and compilation still run.
- **`apps/admin`** reads Firebase and MongoDB **lazily** (never at import), so it boots without credentials; auth, content authoring and media uploads need the `NEXT_PUBLIC_FIREBASE_*` / `FIREBASE_*`, `MONGODB_URI` / `WEBSITE_MONGODB_URI` and `BLOB_READ_WRITE_TOKEN` values in `apps/admin/.env.local`.
- `pnpm lint`, `pnpm type-check` and `pnpm test` all pass offline with no secrets.

## Documentation

- **Product brain (the "church definition")** — [`docs/product/`](docs/product/README.md): the one-paragraph definition, mission/values/voice (draft), `scope-and-boundaries.md` (the hard IN/OUT/DEFERRED filter — no logins, no payments, no public UGC, no in-product AI), `content-types.md`, `editorial-and-content-rules.md`, and `ai-era-strategy.md`. The `product-manager` agent loads this folder on every run. Read it before shaping product work.
- **Full platform architecture documentation** lives in Linear project documents going forward.
- **Engineering docs** — in `docs/architecture/`:
  - `architecture.md` — App Router routes, the MongoDB + Vercel Blob + Ministry Admin content platform, request lifecycle, path aliases, security posture.
  - `code-patterns-and-conventions.md` — the observed "how it's actually written" code-review (2026-06-22, **validated 2026-12-25**): the RSC/fetch-in-page mental model, the converged UI design system, per-finding status + the ticket map (Epic ICR-9 / `P-ICR-10`). The §10 convention baseline is now encoded in `CLAUDE.md` (`ICR-38`).
  - `monorepo-packages.md` — the `@idcr/config` + `@idcr/ui` workspace packages: what each exports, why `@idcr/ui` ships raw source via `transpilePackages`, why `paths` aliases must stay out of the shared tsconfig base, why there's no Tailwind preset, the logo-path-vs-bytes split, the verified Vercel/pnpm workspace deploy behavior, and the tokens contract `apps/admin` must satisfy.
  - `design-system.md` — the living shared design system for both apps: the 7-line `globals.css` / `@source not` token contract, derived & feedback tokens, the "design system first" rule and `ds-allow:` marker convention, the shipped 30-primitive `@idcr/ui` catalog, `BRAND_COLORS`/`BRAND_DARK_COLORS`/`BRAND_FONTS`/`hexToRgba` for non-CSS surfaces, the live `/design-system` catalog with screenshot/axe tests (§10), and the automated local guardrails (`pnpm verify:design-system`, `scripts/verify-built-css.mjs`, §11).
  - `data-retention.md` — retention and erasure for `website.contact` and `website.likes` (ICR-139): 24-month contact TTL index, 365-day visitor-id prune with the `visitorLikedAt` array and the daily `/api/cron/likes-retention` cron, the guarded `scripts/data-retention.ts` CLI (dry run by default, production human-only), and the erase-on-request runbook.
  - `admin-database.md` — `apps/admin`'s two-connection MongoDB model: one self-contained connection string per database (`MONGODB_URI` → `ministry-admin*`, `WEBSITE_MONGODB_URI` → `website*`), each with a single-database Atlas user; the positive-allowlist name assertions, the two-layer (grant + assertion) safety argument, and the verified driver fail-closed behavior.
  - `admin-integration-testing.md` — `apps/admin`'s local `ministry-admin-test` replica-set integration harness (`ICR-184`, `mongodb-memory-server-core`): fail-closed `^ministry-admin-(test|qa|e2e)$` allowlist, `// @vitest-environment node` authoring rules, clean client/index-memo teardown, `~/.cache/mongodb-binaries` offline caching, and measured `pnpm test:local` runtime impact.
  - `admin-auth.md` — `apps/admin`'s native Firebase session-cookie auth: the sign-in → `POST`/`DELETE /api/auth/session` → cookie lifecycle, `getCurrentUser` (authoritative, `checkRevoked:true`) vs the proxy (fast convenience, `checkRevoked:false`), the invite-only provisioning gate (and why the client never deletes a Firebase credential on a refused sign-in), roles/`preferredLocale` resolved from Mongo (never the token), the per-user language preference lifecycle, the deliberate divergences from `divinelab/toulmin-lab`'s NextAuth/custom-claims model, and the preview-vs-staging-vs-manual QA verifiability boundary.
  - `admin-rbac.md` — `apps/admin`'s granular RBAC (ICR-128): the 15-key `PERMISSIONS` const-map registry and its reject-at-write/ignore-at-read symmetry, `requirePermission()` as the one IO boundary (and why permissions are never cached in the token or session cookie, for instant mid-session revocation), the last-admin invariant as a post-state predicate over five mutation paths (not an admin count), the `withAdminTransaction` rules and the `abortTransaction`-as-refusal pattern, the audit log and why `users:manage`/`roles:manage` are admin-equivalent by construction, the `people:pii` field-omission helper's scope boundary (enforcement primitive here, real DTOs in ICR-129), and the surfaces deliberately left ungated.
  - `admin-qa-account.md` — the standing QA account (ICR-222) automated QA signs in with on admin previews and staging: Admin in `ministry-admin-staging` only, credentials only in the git-ignored `qa-env.json`, the `yoke/qa-auth@1` sign-in command and its exact host allowlist, page-status probes (never follow redirects), why production refuses it by Firebase project isolation (staging + previews on `idcr-admin-staging`, production on `idcr-admin`), why runs must not overlap (sign-out revokes every session), and the provision / rotate / decommission runbooks.
  - `qa-db-read.md` — the committed read-only QA database-read command (`apps/admin/scripts/qa-db-read.ts`, contract `yoke/qa-db-read@1`, ICR-223): exact per-env database allowlists, prefix-routed URI selection (`--project idc-redentor-admin` for both staging DBs), read-only query/stage/operator guards, PII/secret scrubbing, and why locally registered write-capable Mongo MCP servers must not be used.
  - `admin-bootstrap.md` — the one-time `seed:admin` bootstrap: why an invite-only panel needs it, the six guards, the `MONGODB_URI`-path requirement and the silent `test` fallback, why re-running is safe, and the Google-sign-in-only constraint on the first sign-in.
  - `admin-navigation.md` — `apps/admin`'s responsive nav (ICR-126) and completed PWA shell (ICR-125): the single `NAV_ITEMS` module and its adaptive 5-flat/4+More `splitNavItems()` rule, why `NavLink` takes pre-rendered `children` and never a `NavItem`, why `usePathname` must come from `@src/i18n/routing`, permission filtering in `AppShell`, the `fixed` tab bar + `main`-padding layout choice, maskable + iOS icons, `viewport-fit=cover` + `apple-mobile-web-app-capable`, zero-dependency PII-safe `/sw.js`, static `/offline/{es-AR,en-US}` route, `proxy.ts` bypasses, and sign-out runtime cache cleanup.
  - `i18n.md` — next-intl setup, locales, message files, the `src/proxy.ts` middleware, locale alternates/hreflang.
  - `forms-and-email.md` — contact + subscribe flows, the SendGrid/Resend adapter, templates, spam/PII handling.
  - `likes-and-mongodb.md` — the cached Mongo client, `website*` DB collections (`likes`, `contact`, `broadcast_log`, `content_pdf_jobs`, and content collections), visitor de-dup, write safety.
  - `seo-and-metadata.md` — `lib/metadata.ts`, the `seo_entries` collection (`getSeo`), OG/Twitter cards, JSON-LD, dynamic `sitemap.xml`, locale alternates.
  - `observability-sentry.md` — `@sentry/nextjs` across server/edge/client, the `options.ts` single source of truth, the `/monitoring` tunnel vs. CSP/proxy-matcher traps, and the locked PII posture.
  - `agent-harness.md` — how to use the agents and commands; the human-gated tracker automation.
  - `deployments.md` — production deploys: `production-hold` and why `main` reaches staging only, one release shipping both apps from one commit, the `git archive` deploy script (`scripts/deploy-prod.sh`), per-app rollback, production actions a merge does not perform. Never deploy production or push `production-hold` outside an owner-approved release.
  - `predica-bibleverse-reuse.md` — how `/predica` dedups scripture: server-side upsert in `POST /api/predica/sermons` keyed by `@idcr/content`'s version-scoped `bibleVerseKey` (`book|chapter|from|to|version`); cross-sermon reuse + sermon re-run safety.
  - `predica-rerun-idempotency.md` — re-running `/predica` safely: pre-flight transcript reuse by audio hash, SHA-256 media dedupe, **Gate 0** lookup (`/api/predica/sermons/lookup`), optimistic-revision update-in-place (`POST /api/predica/sermons` `mode: "update"`, `409` human-edit conflict guard), and automatic Media Library usage tracking (no client-side delete).
  - `predica-voice-profiles.md` — the per-preacher voice-coach learning loop: `predica-voice-coach` (step 2.5) learns the preacher's style from the **corrected transcript only** and maintains a local-only (gitignored), human-curatable two-zone profile (`tasks/predicas/_voices/<preacher-slug>.md`: Zone A human-curated + Zone B append-only log) that the writer reads to compound voice quality. Idempotent, non-blocking, style-only.
  - `contributing.md` — branch/commit/PR conventions, releases (Changesets), husky/CI gates, the worktree flow.
  - `versioning.md` — the Changesets per-app versioning model: independent lines, cascading internal packages, frozen root, the bump mapping, the direct-push release flow.
  - `gtm-ga4-setup.md` — _(existing)_ GTM/GA4 analytics + consent setup.
