# Monorepo Packages — `@idcr/config` + `@idcr/ui`

> **Monorepo note:** the site lives under **`apps/web/`**. Package paths in this doc
> (`packages/config/…`, `packages/ui/…`) are repo-root paths — they are workspace members
> alongside `apps/web/`, not nested under it.

> **Purpose:** Why two shared workspace packages exist, what each one is and isn't for, and the
> non-obvious constraints a future consumer (`apps/admin`) must respect. Written for ICR-16 ("M1a
> Monorepo: extract `@idcr/config` + `@idcr/ui`"), the first ticket to prove workspace-package
> wiring ahead of the admin app.
> **Last reviewed:** 2026-12-24 (ICR-244)

## 1. The two packages and their surface

Both packages are **`"private": true`**, start at **`"version": "0.0.0"`**, and are consumed only via
the `workspace:*` protocol — they are never published to a registry. Under **Changesets**
(`docs/architecture/versioning.md`) they still version: a change to `@idcr/config`/`@idcr/ui` bumps
that package and cascades a patch to the apps that consume it. Each app (`@idcr/web`, `@idcr/admin`)
keeps its own independent version line; the root `package.json` is frozen.

**`packages/config`** (`@idcr/config`) — four base configs, each exposed as its own subpath
export, no default export:

```json
"exports": {
  "./tsconfig.base.json": "./tsconfig.base.json",
  "./eslint.base.mjs": "./eslint.base.mjs",
  "./postcss.base.mjs": "./postcss.base.mjs",
  "./prettier.base.json": "./prettier.base.json"
}
```

- `tsconfig.base.json` — the _shareable_ compiler options only (`target`, `lib`, `strict`,
  `module`, `moduleResolution: "bundler"`, `jsx`, …). No `paths`, no `baseUrl` — see §3.
- `eslint.base.mjs` — the shared flat-config array (`eslint-config-next` core-web-vitals +
  `/typescript`, plus the repo's two overrides). `apps/web/eslint.config.mjs` spreads it and adds
  its own app-specific `ignores`.
- `postcss.base.mjs` — the `@tailwindcss/postcss` plugin object. `apps/web/postcss.config.mjs`
  re-exports it verbatim.
- `prettier.base.json` — the four shared Prettier keys. The root `.prettierrc.json` is now the
  bare string `"@idcr/config/prettier.base.json"`.

**`packages/ui`** (`@idcr/ui`) — raw TS/CSS source, five subpath exports (the last three added in
ICR-248):

```json
"exports": {
  ".": "./src/index.ts",
  "./tokens.css": "./src/tokens.css",
  "./base.css": "./src/base.css",
  "./fonts": "./src/fonts.ts",
  "./theme": "./src/theme/index.ts"
},
"sideEffects": ["./src/tokens.css"]
```

- `.` → `cn()`, `LOGO` (typed path constants, §5), `BRAND_COLORS`, `BRAND_DARK_COLORS`,
  `BRAND_COLOR_CSS_VARS`, `BRAND_FONTS`, and `hexToRgba` (plus `BrandColorKey` /
  `BrandDarkColorKey` / `BrandFontKey` — the RSC-safe light/dark hex and font mirror of
  `tokens.css` for HTML emails, sermon PDFs, PWA manifests, offline HTML, and featured cards, added
  in ICR-243 and extended in ICR-244), `ELEVATIONS`, `Z_LAYERS`, and `MOTION_DURATIONS` (ICR-249),
  and all **30 shared UI primitives** (the 14 ICR-18 system primitives + 6 companion primitives from ICR-241 and
  ICR-242, plus the six promoted from `apps/web` by ICR-247 and the four added by ICR-250, in
  folder+barrel layout under
  `packages/ui/src/components/`): `Button`,
  `Input`, `Textarea`, `Label`, `Checkbox`, `Select`, `Field`, `Dialog`, `ConfirmDialog`,
  `DropdownMenu`, `ActionMenu`, `Card`, `Table`, `Notice`, `Badge`, `Avatar`, `Tabs`, `Pagination`,
  `SegmentedToggle`, `Sidebar`, `Typography`, `Toast` (with `Toaster`, `useToast` and `toast`),
  `Spinner`, `Container`, `Divider`, `SectionHeader`, `PageHeader`, `EmptyState`, `Skeleton`, and
  `Tooltip`. The root barrel (`src/index.ts`) carries **no** `"use client"`
  directive — only interactive Radix modules (`Label`, `Checkbox`, `Select`, `Dialog`,
  `ConfirmDialog`, `DropdownMenu`, `ActionMenu`, `Avatar`, `Tabs`, `SegmentedToggle`,
  `SidebarTooltip`, `Tooltip`, and the toast modules `Toast`, `Toaster` and `use-toast`) carry `"use client"` — so Server Components can import stateless primitives and
  brand tokens (`Button`, `Input`, `Textarea`, `Field`, `Card`, `Table`, `Notice`, `Badge`,
  `Pagination`, structural `Sidebar` containers/items, `Typography`, `Divider`, `Container`,
  `SectionHeader`, `Spinner`, `PageHeader`, `EmptyState`, `Skeleton`, `cn`, `LOGO`, `BRAND_COLORS`,
  `BRAND_DARK_COLORS`, `BRAND_COLOR_CSS_VARS`, `BRAND_FONTS`, `hexToRgba`, `ELEVATIONS`,
  `Z_LAYERS`, `MOTION_DURATIONS`) directly. Declares `peerDependencies` on `react` /
  `react-dom`, owns the shared Radix/CVA/Lucide runtime dependencies (including `@radix-ui/react-toast`, which no
  app declares), and runs ESLint
  (`@idcr/config/eslint.base.mjs`) plus Vitest (`jsdom` + `@testing-library/react` +
  `@testing-library/jest-dom/vitest`).
- `./tokens.css` → the brand `@theme`/`:root`/`.dark` block moved verbatim out of
  `apps/web/src/app/globals.css` (§7) and expanded with derived/feedback tokens in ICR-240.
- `./base.css` → the shared `@layer base` rules (border colour, `body` font and colours, serif
  `h1`–`h6`), moved verbatim out of both `globals.css` files (ICR-248). Not listed in `sideEffects`:
  that field exists for JS tree-shaking and only CSS `@import`s ever reach this file.
- `./fonts` → `outfit`, `playfairDisplay` and `fontVariables`: the **only** `next/font/google`
  calls in the repo. Each root layout, `not-found` and `global-error` imports `fontVariables` for
  its `<body>` className. No `"use client"`, so server layouts and the client `global-error.tsx`
  can both import it.
- `./theme` → `ThemeProvider` (fixed `next-themes` settings: `class`, `system`, `enableSystem`,
  `disableTransitionOnChange`, children only) and `ThemeToggle` (`ghost` / `outline` / `menu`
  variants, labels passed in as `{ toDark, toLight }`, so `@idcr/ui` imports no `next-intl`). Both
  are `"use client"`.

  **Why `fonts` and `theme` are subpaths, not part of the root barrel.** The barrel is imported by
  plain-Node code (email templates, predica scripts using `BRAND_COLORS`/`LOGO`) and by every app
  test. A `next/font` call throws outside Next, and `next-themes` is client-only, so keeping both
  out of `index.ts` keeps that code working. `packages/ui/src/design-tokens.test.ts` pins this.

  **Peers.** `next` (`^16.0.0`) and `next-themes` (`^0.4.0`) are `peerDependencies` (plus
  `devDependencies` so the package's own tests resolve them); both apps declare `next` and
  `next-themes` themselves. **Rule: `packages/ui` must resolve the same single copy of `next` and
  `next-themes` as both apps.** Check with `readlink -f` on `packages/ui/node_modules/next`,
  `apps/web/node_modules/next` and `apps/admin/node_modules/next` (same for `next-themes`); two
  copies would split the theme context and break `vi.mock("next-themes")` in app tests.

  **`next/font` from a workspace package — verified, not assumed (ICR-248, standing rule 2).**
  - _Docs._ The Next.js 16.2.11 docs (`node_modules/next/dist/docs/01-app/03-api-reference/02-components/font.md`
    and nextjs.org/docs/app/api-reference/components/font, "Using a font definitions file") say that
    each call to a font function hosts the font as one instance, so a font used in several places
    should be loaded in one file and the font object imported where needed. They say **nothing**
    about a definitions file inside a workspace package compiled through `transpilePackages`, so the
    docs alone do not settle it.
  - _Build proof._ With `fonts.ts` in `packages/ui`, `pnpm --filter @idcr/web build` and
    `pnpm --filter @idcr/admin build` both succeed. In each built stylesheet under
    `.next/static/chunks/` the `@font-face` rules for Outfit and Playfair Display (and their
    fallback faces) are present, together with the generated variable classes
    (`.outfit_…__variable{--font-outfit:"Outfit", "Outfit Fallback"}` and the Playfair equivalent),
    and the woff2 files sit in `.next/static/media/`.
  - _Computed fonts._ On `next start` in headless Chromium, `body` computes
    `Outfit, "Outfit Fallback", …` and the first heading `"Playfair Display", "Playfair Display
Fallback", …`, with no hydration message in the console: on the admin login page and 404 page,
    and for the web app on a throwaway route that used the same `fontVariables` + `globals.css`
    (the web locale pages need MongoDB, which a local run lacks; the route was deleted afterwards).
    The web e2e spec passes on staging as the pre-change baseline.

`apps/web` and `apps/admin` consume `@idcr/config`, `@idcr/ui`, and `@idcr/content` via `"workspace:*"`.

**`packages/content`** (`@idcr/content`) — raw TS content model, Zod 4 schemas, registries, and
shared TipTap 3 extension list (added in ICR-194), two subpath exports:

```json
"sideEffects": false,
"exports": {
  ".": "./src/index.ts",
  "./tiptap": "./src/tiptap/index.ts",
  "./preview": "./src/preview/index.ts"
}
```

- `.` → `ContentDoc` envelope, `Localized<T>` (`LOCALES`, `DEFAULT_LOCALE`, `Locale`), collection-name constants, lenient `draft` / strict
  `publishable` / `.partial()` `update` Zod schemas (with zero `.default()` calls), constrained
  rich-text profiles and Zod document validator, derived status (`deriveStatus`/`canonicalEqual`),
  natural keys (`slugify`/`isValidSlug`/`bibleVerseKey`), fixed-entry/page/block/reference-path
  registries, and `extractReferences`. Depends only on `zod` (peerDependency `^4.6.0`) — no React,
  no `mongodb`/`bson`, and no TipTap on the main entry so `apps/web` never bundles ProseMirror for
  validation. Declares `"sideEffects": false` (ICR-30) so ESM tree-shaking drops unused Zod schemas
  whenever client-reachable modules import pure constants (`LOCALES`, `DEFAULT_LOCALE`, rich-text
  constants) from the barrel.
- `./tiptap` → `createRichTextExtensions(profile)`, href-only `CustomLink`, `EmbeddedMedia`, and
  `TIPTAP_EDITOR_DEFAULTS`. Consumed by the admin editors (`apps/admin`).
- `./preview` → signed Draft Mode link helpers (`signPreviewLink`, `verifyPreviewLink`,
  `classifyPreviewPath`).

Both `apps/web/next.config.ts` and `apps/admin/next.config.ts` include `"@idcr/content"` in
`transpilePackages`, and `apps/web/next.config.ts` includes `"@idcr/content"` in
`experimental.optimizePackageImports` alongside `"@idcr/ui"` (paired with `"sideEffects": false` in
`packages/content/package.json`) so client-reachable modules (`src/i18n/routing.ts`,
`src/i18n/config.ts`, `lib/content/rich-text/render.tsx`) never pull Zod schemas into `apps/web`
client bundles. Plain `.mjs` scripts (`.claude/scripts/predica/`) do **not** import it.

## 2. Why `@idcr/ui` ships raw source, not a build

`@idcr/ui` has **no build step and no `dist/`** — nothing for Turbo to sequence ahead of
`apps/web`'s or `apps/admin`'s build. Both `apps/web/next.config.ts` and `apps/admin/next.config.ts`
opt it into `transpilePackages: ["@idcr/content", "@idcr/ui"]` and
`experimental.optimizePackageImports` (`["@idcr/ui", "@idcr/content"]` in `apps/web`; `["@idcr/ui"]`
in `apps/admin`), while `packages/ui/package.json` declares `"sideEffects": ["./src/tokens.css"]`
(and `packages/content/package.json` declares `"sideEffects": false`) so ESM tree-shaking drops
unused primitive modules, Radix UI dependencies, and Zod schemas from the raw-source barrels
(keeping admin-only overlays/selects and Zod schemas out of `apps/web`'s client bundle) while
preserving `@idcr/ui/tokens.css`. Resolution is split across two toolchains that each already handle
raw workspace source for free:

- **TypeScript** resolves it because `tsconfig.base.json` sets `moduleResolution: "bundler"`,
  which reads the package's `exports` map directly and lands on `./src/index.ts` — no `types`
  field or compiled `.d.ts` needed.
- **Vitest** resolves it because pnpm links `@idcr/ui` into `node_modules/@idcr/ui` as a
  **symlink to a real path outside `node_modules`** (`apps/web/node_modules/@idcr/ui ->
../../../../packages/ui`). Vite does not transform `node_modules` by default, but it follows
  symlinks and transforms the real (non-`node_modules`) target normally — so `cn.test.ts` runs
  under Vite's transform pipeline with zero extra config.

This is the standard "raw source workspace package" pattern for a private in-repo package: it
trades a build step for a resolver dependency (bundler-mode TS + a symlinking package manager),
which is the correct trade when the only consumer is another package in the same workspace.

## 3. `paths` aliases MUST stay in `apps/web/tsconfig.json` — never in the base

`apps/web/tsconfig.json` extends the base and layers its own `paths`:

```json
{
  "extends": "@idcr/config/tsconfig.base.json",
  "compilerOptions": {
    "plugins": [{ "name": "next" }],
    "paths": {
      "@public/*": ["./public/*"],
      "@src/*": ["./src/*"],
      "@lib/*": ["./lib/*"],
      "@icons/*": ["./public/assets/svg/*"]
    }
  }
}
```

**This is a live trap, stated plainly: there is no `baseUrl` set anywhere in this chain.** A
relative `paths` entry in an _extended_ tsconfig resolves against **the file that declares the
`paths` block**, not against the file doing the extending. If `paths` were moved into
`tsconfig.base.json` (inside `packages/config/`), `@src/*` would silently resolve to
`packages/config/src/*` instead of `apps/web/src/*` — every `@src/…` import in the app would
break, and TypeScript would report the errors at arbitrary downstream call sites, not at the
config change itself.

It also breaks a second, independent thing: `apps/web/vitest.config.ts` uses the
`vite-tsconfig-paths` plugin, which reads `paths` straight out of `apps/web/tsconfig.json` at
test time. Moving `paths` into the base would desync Vitest's alias resolution from TypeScript's
the same way.

**Rule:** `tsconfig.base.json` carries only compiler options with no path semantics. Any
app-specific `paths`, `include`, `exclude`, or `plugins` block belongs in that app's own
`tsconfig.json`, declared where it's read.

## 4. Why there is no Tailwind preset in `packages/config`

Tailwind v4 in this repo is **CSS-first**: there is no `@config` directive anywhere in
`apps/web/src/app/globals.css` or elsewhere, so a JS `tailwind.config.ts` is **never loaded** —
`postcss.base.mjs` only wires the `@tailwindcss/postcss` plugin, which reads Tailwind
configuration from `@theme` blocks in CSS, not from a JS config object.

`apps/web/tailwind.config.ts` existed before this ticket but was provably dead code: it only
registered the `@tailwindcss/typography` plugin, and the app uses **zero** `prose` classes
anywhere. It was deleted, along with the now-unused `@tailwindcss/typography` dependency —
deleting an unloaded config file cannot change a rendered pixel.

**Under Tailwind v4 CSS-first, the shared "preset" _is_ `@idcr/ui/tokens.css`** (§7) — a consumer
gets the brand design tokens by `@import`-ing that file, not by extending a JS preset. Do not
reintroduce a JS Tailwind config/preset in `packages/config`; it would be exactly the same class
of dead config this ticket just removed.

## 5. Why the logo PNGs stay in `apps/web/public/` — `@idcr/ui` exports only paths

`packages/ui/src/logo.ts` exports typed path **constants**, not the image bytes:

```ts
export const LOGO = {
  default: "/assets/img/redentor_logo.png",
  light: "/assets/img/redentor_logo_light.png",
  dark: "/assets/img/redentor_logo_dark.png",
  default100: "/assets/img/redentor_logo_100.png",
  light100: "/assets/img/redentor_logo_light_100.png",
  dark100: "/assets/img/redentor_logo_dark_100.png",
} as const;
```

The six PNG files themselves live only in `apps/web/public/assets/img/`. Two consumers need an
**absolute URL to a real served file**, not a component or a bundler-resolved import: OG/Twitter
social cards (`lib/metadata.ts`, `lib/sermonMetadata.ts`) and the email templates
(`src/templates/contact-form.template.ts`, `broadcast.template.ts`, both plain HTML strings with a
`{{baseUrl}}` placeholder — both email headers render `LOGO.light` over the `#0059B3` primary-blue
background for legibility, since `LOGO.default` is a blue wordmark on transparent). Neither can
resolve a package import at the point they need the URL, so a real file has to exist under the
requesting app's own `public/`.

**Vercel Blob was explicitly considered and rejected** for a shared logo store: `public/` is
_already_ served from Vercel's edge CDN, so Blob would buy no speed or availability, while adding
real cost — a new dependency, an env var to manage, a CSP `img-src` change to a
**security-sensitive** file (`config/headers.js`), and it would turn the above-the-fold Navbar
logo into a remote network fetch on every page load. None of that is a win for a single static
asset that already lives at the edge.

**Consequence for `apps/admin`:** when the admin app needs the logo, it copies the six PNGs into
its own `public/assets/img/` once (a one-time `cp`, not a maintained sync script or build step —
consistent with the "raw source, no build" posture of §2) and imports the same `LOGO` path
constants from `@idcr/ui`. The constants are the single source of truth for the _paths_; each app
is the source of truth for the _bytes_ it serves.

## 6. Vercel + pnpm workspace — verified, not assumed

The deploy risk for this ticket was whether Vercel — which builds this repo with **Root Directory
= `apps/web`** and `buildCommand: next build` — can resolve a `workspace:*` dependency that lives
outside that root directory (`packages/*`). This was **verified empirically** against a real
deployment's build log, not assumed:

```
Detected Turbo. Adjusting default settings...
Running "install" command: `pnpm install --frozen-lockfile`...
Scope: all N workspace projects
../.. prepare$ husky
```

`../.. prepare$ husky` proves Vercel's install step runs from the **workspace root**, one level
above the configured Root Directory, with every workspace project (now 4, up from 2 before this
ticket) in scope. So `workspace:*` deps **do** resolve on Vercel.

Two things are binding as a result:

1. **`pnpm-lock.yaml` is load-bearing on deploy, not just CI.** The install command is
   `pnpm install --frozen-lockfile` — a lockfile that's stale relative to `packages/*` or
   `apps/web/package.json` fails the **production deploy**, not merely a CI check. Every
   checkpoint that adds/changes a workspace dependency must commit the regenerated
   `pnpm-lock.yaml`.
2. **`prebuild`/`postbuild` lifecycle hooks never run on Vercel.** The Vercel build command
   invokes `next build` directly, bypassing pnpm's script runner entirely — and pnpm disables
   pre/post lifecycle scripts by default regardless. Never make a deploy depend on a `prebuild` or
   `postbuild` hook (this is part of why the logo strategy in §5 is a one-time copy at admin-setup
   time, not an automated pre-build copy step).

## 7. The tokens contract for `apps/admin`

`packages/ui/src/tokens.css` was moved out of `apps/web/src/app/globals.css` **verbatim, with no
value edits** — `@custom-variant dark`, the full `@theme inline { … }` block, the `:root { … }` /
`.dark { … }` HSL variable blocks, and the `@keyframes highlight` rule. `globals.css` now just
imports it (plus `@idcr/ui/base.css` since ICR-248, see §8):

```css
@import "tailwindcss";
@import "@idcr/ui/tokens.css";
@import "@idcr/ui/base.css";
```

Because the move was verbatim, **two entries in the token file are coupled to `apps/web`
specifically**, and any future consumer (`apps/admin`) must satisfy them before the tokens will
render correctly:

- `--font-sans` / `--font-serif` reference `--font-outfit` / `--font-playfair` — those CSS custom
  properties come from `next/font`, not from `tokens.css` itself. Since ICR-248 the contract is met
  by `@idcr/ui/fonts`: a consumer applies `fontVariables` to its `<body>` className. A consumer that
  doesn't (or otherwise define those two variables) falls back to the browser default font.
- `--background-image-community` is a **root-absolute** URL:
  `url("/assets/img/community_redentor_camp.jpeg")`. It resolves against whichever app's
  `public/` is serving the page — a consumer without that file at that exact path gets a missing
  background image, not an error.

Neither is fixed in this ticket — documenting the contract was the deliberate scope boundary (see
`tasks/specs/ICR-16-extract-config-ui-packages.md` §14, open question 1). `apps/admin` must either
ship that background image at the same path, or override the token after importing
`@idcr/ui/tokens.css` (the font half is now covered by `@idcr/ui/fonts`).

## 8. Tailwind class scanning — `@source` and `@source not` in both apps (ICR-240, ICR-244)

Tailwind v4's automatic content scanning starts from each app's own directory, so it never walks
into `packages/ui`. Both `apps/web/src/app/globals.css` and `apps/admin/src/app/globals.css`
(byte-identical) therefore declare an explicit `@source` right after the `@import` lines, followed
by three `@source not` lines excluding `packages/ui` tests/specs, `__tests__`, and `test-utils`
(ICR-244). The whole file is these seven lines (the `@layer base` block lives in `@idcr/ui/base.css`;
Tailwind inlines package `@import`s before it runs `@apply`, as it already does for `tokens.css`):

```css
@import "tailwindcss";
@import "@idcr/ui/tokens.css";
@import "@idcr/ui/base.css";
@source "../../../../packages/ui";
@source not "../../../../packages/ui/**/*.{test,spec}.{ts,tsx,js,jsx,mjs,cjs}";
@source not "../../../../packages/ui/**/__tests__";
@source not "../../../../packages/ui/src/test-utils";
```

The paths resolve relative to the stylesheet: four `../` levels from `apps/<app>/src/app/` reach the
repo root (three would point at the non-existent `apps/packages/ui`). Without `@source`, a utility
used only inside `packages/ui` is never generated and renders unstyled with **no error and no
warning**. Without the three `@source not` lines, Tailwind scans `packages/ui` unit tests (such as
`cn.test.ts`) and emits test-only rules like `.z-50` and `.shadow-black/20` into both apps'
production CSS bundles. `apps/{admin,web}/src/design-tokens.test.ts` (pre-build via
`@tailwindcss/postcss`) and `scripts/verify-built-css.mjs` (post-build in `pnpm build:local`)
enforce both invariants. See `design-system.md` §2, §6, and §11.

## See also

- `tasks/specs/ICR-16-extract-config-ui-packages.md` — the full decision record (locked design
  decisions, edge cases, checkpoint-by-checkpoint verification) this doc summarizes.
- `docs/architecture/contributing.md` — branch/commit/PR conventions and the worktree flow that
  apply equally to package changes.
