# ICR-30 — Clean up dead code, unused form deps & duplicate locale lists

> Ticket: [ICR-30](https://linear.app/divinelab/issue/ICR-30) · branch
> `fix/ICR-30-dx-clean-up-dead-code` · tier `standard` · autonomy `full`

## 1. Reading of the acceptance criteria

1. **AC 1 — Delete `apps/web/src/utils/classNames.ts`, `apps/web/src/components/features/blog-post-details/KeywordTags.tsx` (and its barrel export), and `apps/web/src/constants.ts` with zero dangling references.**
   - Remove all three dead files (verified 0 callers across `apps/` and `packages/`) and delete the
     `export { KeywordTags } from './KeywordTags';` line from
     `apps/web/src/components/features/blog-post-details/index.ts`.
   - Leave `BlogPostActions.tags` untouched in `apps/web/public/locales/{es-AR,en-US}.json` and
     `apps/web/src/i18n/blog-post-actions-i18n.test.ts` (per the ticket's guidance: that test pins
     exact key parity for `BlogPostActions`).

2. **AC 2 — Remove `@hookform/resolvers` and `react-hook-form` from `apps/web/package.json` and update `pnpm-lock.yaml` cleanly.**
   - Both packages have 0 imports across `apps/` and `packages/` now that `ICR-37` deleted
     `apps/web/src/components/ui/form.tsx`.
   - Delete `"@hookform/resolvers"` and `"react-hook-form"` from `apps/web/package.json`
     `dependencies` and regenerate `pnpm-lock.yaml` via `pnpm install` so Vercel's
     `pnpm install --frozen-lockfile` succeeds cleanly.

3. **AC 3 — `apps/web/src/i18n/routing.ts`, `apps/web/src/i18n/config.ts`, and `apps/web/src/service/broadcast/types.ts` derive their locale list from `@idcr/content` (`LOCALES` / `DEFAULT_LOCALE`) instead of duplicating `["es-AR", "en-US"]`.**
   - `apps/web/src/i18n/routing.ts`: import `{ DEFAULT_LOCALE, LOCALES } from "@idcr/content"` and
     pass `locales: LOCALES, defaultLocale: DEFAULT_LOCALE` to `defineRouting(...)`.
   - `apps/web/src/i18n/config.ts`: import `{ DEFAULT_LOCALE, LOCALES, type Locale } from "@idcr/content"`,
     re-export `type { Locale }`, and define `i18n = { defaultLocale: DEFAULT_LOCALE, locales: LOCALES } as const`.
     Keep `isValidLocale`, `localesPath`, and `buildLocaleAlternates` unchanged.
   - `apps/web/src/service/broadcast/types.ts`: import `{ DEFAULT_LOCALE, LOCALES, type Locale } from "@idcr/content"`
     and export `BROADCAST_LOCALES = LOCALES`, `type BroadcastLocale = Locale`, and
     `DEFAULT_BROADCAST_LOCALE: BroadcastLocale = DEFAULT_LOCALE`. Keep `broadcastInputSchema` and
     all exported symbol names identical so downstream consumers require zero changes.
   - **Client-bundle bloat guard:** `routing.ts` and `config.ts` are imported by client components
     mounted in the root locale layout (`Navbar`, `LanguageSwitcher`, `MainMenu*`, etc.), whereas
     `@idcr/content`'s barrel (`packages/content/src/index.ts`) re-exports Zod schemas alongside
     `model/localized.ts`. Add `"@idcr/content"` to `experimental.optimizePackageImports` in
     `apps/web/next.config.ts` (alongside `"@idcr/ui"`) so Next.js 16 Turbopack's barrel optimizer
     resolves `LOCALES`/`DEFAULT_LOCALE` directly from `packages/content/src/model/localized.ts`
     without bundling `@idcr/content`'s Zod schemas into `apps/web` client chunks. Verify empirically
     with `pnpm --filter @idcr/web bundle:stats --compare` before and after the change (gzip delta
     ~0 KB across every route).

4. **AC 4 — `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` pass.**
   - The full local verification stack is green, and a `@idcr/web` `patch` changeset is added in
     `.changeset/` (`fix` commit type per `docs/architecture/versioning.md`).

## 2. Files to add or change, and the tests

### Production & config files

| File                                                                 | Change                                                                                                                                                |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/utils/classNames.ts`                                   | **Delete** (dead pre-`cn()` helper, 0 callers).                                                                                                       |
| `apps/web/src/components/features/blog-post-details/KeywordTags.tsx` | **Delete** (dead component, 0 callers).                                                                                                               |
| `apps/web/src/components/features/blog-post-details/index.ts`        | Remove `export { KeywordTags } from './KeywordTags';`.                                                                                                |
| `apps/web/src/constants.ts`                                          | **Delete** (dead `revalidateDuration = 60`, 0 callers).                                                                                               |
| `apps/web/package.json`                                              | Remove `@hookform/resolvers` and `react-hook-form` from `dependencies`.                                                                               |
| `pnpm-lock.yaml`                                                     | Regenerate cleanly via `pnpm install` after removing the two dependencies.                                                                            |
| `apps/web/src/i18n/routing.ts`                                       | Import `DEFAULT_LOCALE` and `LOCALES` from `@idcr/content` and pass them to `defineRouting(...)`.                                                     |
| `apps/web/src/i18n/config.ts`                                        | Import `DEFAULT_LOCALE`, `LOCALES`, and `type Locale` from `@idcr/content`; re-export `Locale`; back `i18n` with those constants.                     |
| `apps/web/src/service/broadcast/types.ts`                            | Import `DEFAULT_LOCALE`, `LOCALES`, and `type Locale` from `@idcr/content`; alias `BROADCAST_LOCALES`, `BroadcastLocale`, `DEFAULT_BROADCAST_LOCALE`. |
| `apps/web/next.config.ts`                                            | Add `"@idcr/content"` to `experimental.optimizePackageImports: ["@idcr/ui", "@idcr/content"]` to prevent Zod leakage to client bundles.               |
| `.changeset/icr-30-dx-clean-up-dead-code.md`                         | **Add** `@idcr/web` `patch` changeset (`fix` commit type per `docs/architecture/versioning.md`).                                                      |

### Tests

| File                                           | Test added / extended                                                                                                                                                                                                                                                                                  | How it fails on the old code                                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/i18n/config.test.ts`             | Assert `expect(i18n.locales).toBe(LOCALES)` and `expect(i18n.defaultLocale).toBe(DEFAULT_LOCALE)` (imported from `@idcr/content`).                                                                                                                                                                     | Fails on old code: `i18n.locales` is a separate hand-declared array literal `["es-AR", "en-US"]`, so `Object.is` (`toBe`) fails.                     |
| `apps/web/src/i18n/routing.test.ts` _(new)_    | Mock `next-intl/navigation` (`createNavigation`) to avoid Vitest's `next/navigation` resolution issue (see `app/[locale]/page.test.tsx`), import real `routing` from `@src/i18n/routing`, and assert `expect(routing.locales).toBe(LOCALES)` and `expect(routing.defaultLocale).toBe(DEFAULT_LOCALE)`. | Fails on old code: `defineRouting` returns the config object as-is, and old `routing.locales` is a separate array literal, so `toBe(LOCALES)` fails. |
| `apps/web/src/service/broadcast/types.test.ts` | Assert `expect(BROADCAST_LOCALES).toBe(LOCALES)` and `expect(DEFAULT_BROADCAST_LOCALE).toBe(DEFAULT_LOCALE)`.                                                                                                                                                                                          | Fails on old code: `BROADCAST_LOCALES` is a separate hand-declared array literal `["es-AR", "en-US"]`, so `toBe(LOCALES)` fails.                     |

## Assumptions

1. **Keep `BlogPostActions.tags` untouched in locale JSONs and `blog-post-actions-i18n.test.ts`.**
   `apps/web/src/i18n/blog-post-actions-i18n.test.ts` pins `"tags"` in `EXPECTED_KEYS` for both
   `es-AR.json` and `en-US.json`, and the ticket explicitly says to leave i18n keys untouched when
   unrelated tests assert parity. Source: ICR-30 description and
   `apps/web/src/i18n/blog-post-actions-i18n.test.ts:5-14`.
2. **Preserve exported symbol names in `config.ts`, `routing.ts`, and `broadcast/types.ts`.**
   Keep `i18n`, `Locale`, `routing`, `BROADCAST_LOCALES`, `BroadcastLocale`, and
   `DEFAULT_BROADCAST_LOCALE` exported with identical runtime values and TypeScript types so no
   downstream callers need refactoring. Source: ICR-30 AC 3 and existing callers in `apps/web/src/**`.
3. **Mitigate client-bundle bloat in `apps/web/next.config.ts` without modifying `packages/content/`.**
   `packages/content/src/index.ts` consists solely of pure `export *` re-exports, so adding
   `"@idcr/content"` to `experimental.optimizePackageImports` in `apps/web/next.config.ts` lets
   Turbopack rewrite imports of `LOCALES`/`DEFAULT_LOCALE` directly to `model/localized.ts` without
   touching `packages/content/**` (which would expand QA to `apps/admin` and cascade a version bump
   to `@idcr/admin` for a web-only cleanup). Confirmed empirically via `bundle:stats --compare` during
   implementation. Source: ICR-30 (`Apps: web`), `yoke.config.json` (`qa.apps`),
   `docs/architecture/monorepo-packages.md` §1–§2, and `packages/content/src/index.ts`.
4. **`apps/admin` locale files, `apps/web/src/i18n/request.ts`, `apps/web/src/utils/predica/helpers.ts`, and `buildOgImage` `||` operators are out of scope.**
   None of these are part of ICR-30's acceptance criteria (`Apps: web`; AC 3 names exactly
   `routing.ts`, `config.ts`, and `broadcast/types.ts`). Source: ICR-30 AC 1–3 and Out of scope.
5. **Ship a `@idcr/web` `patch` changeset.**
   The ticket's `commitType` is `fix` and changes ship under `@idcr/web`. Source:
   `docs/architecture/versioning.md` (`fix` → `patch`).
6. **No new Playwright E2E spec is needed.**
   This is a behaviour-preserving dead-code and constant-deduplication cleanup (`QA Depth: light`,
   `Apps: web`); existing `apps/web` E2E / design-system checks and post-merge staging QA on
   `staging.idcredentor.org` verify routing, locale switching, and blog pages. Source: ICR-30 and
   `yoke.config.json`.

## Documents to update

- `docs/architecture/i18n.md` — replace the "defined in two places" note and update the "Adding or
  changing a locale" checklist so `@idcr/content` (`packages/content/src/model/localized.ts`) is
  documented as the single source of truth for `apps/web`'s `config.ts`, `routing.ts`, and
  `broadcast/types.ts`.
- `docs/architecture/code-patterns-and-conventions.md` — update the validation status tables and
  inline notes (§3.1, §6.3, §7, §11.8, §11.9) to mark `classNames.ts`, `KeywordTags.tsx`,
  `constants.ts`, unused `react-hook-form`/`@hookform/resolvers`, and `apps/web` locale
  deduplication as resolved by `ICR-30`.
- `docs/architecture/monorepo-packages.md` — note in §1/§2 that `apps/web/next.config.ts` includes
  `"@idcr/content"` in `experimental.optimizePackageImports` alongside `"@idcr/ui"` so
  client-reachable modules importing `LOCALES`/`DEFAULT_LOCALE` do not pull Zod schemas into client
  bundles.
- `docs/architecture/forms-and-email.md` — update line 272 to note `BROADCAST_LOCALES` is
  re-exported from `@idcr/content`'s `LOCALES`.
- `CLAUDE.md` — drop the stale `(`react-hook-form`+`@hookform/resolvers`)` parenthetical from the
  Zod validation bullet under Code Conventions.
- `tasks/lessons.md` (gitignored, local only — updated in main checkout if a lesson is learned, else
  explicitly noted as nothing learned per canon rule 15).

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

This change preserves runtime behaviour: all `apps/web` routes, locale resolution and redirects
(`/` → `/es-AR`, `/es-AR/*`, `/en-US/*`), hreflang alternate links, `LanguageSwitcher` options,
broadcast/subscribe locale validation, rendered markup, and first-load client JS bundle size (no
Zod or `@idcr/content` schema leakage into client bundles) must remain unchanged.
