# ICR-23 — Standardize `apps/web/src/components` named exports, barrels & path-alias imports

## Acceptance Criteria Reading

1. **AC 1 — Zero `export default` components under `apps/web/src/components/`:** Convert all 6 remaining default-exported components (`BlogPostDetails`, `SermonDetails`, `InfoCommunity`, `LanguageSwitcher`, `SocialLinks`, `BibleVerse`) to named function exports and update every import site, barrel re-export, and unit test/mock that references them.
2. **AC 2 — Consistent `index.ts` barrel in every folder under `apps/web/src/components/{ui,shared,features}/`:** Add the 2 missing barrels (`shared/consent-banner/index.ts` and `shared/language-switcher/index.ts`), update the 2 `export { default as ... }` barrels (`blog-post-details/index.ts`, `sermon-details/index.ts`), standardize all 14 `export * from` barrels to explicit named re-exports (`export { Name } from "./Name";`, plus `export type { NameProps } from "./Name";` where exported — matching `packages/ui/src/components/*/index.ts` and the 10 existing explicit barrels), and update deep-path consumers (`layout.tsx`, `come-meet-us/page.tsx`, and the 6 converted components' consumers) plus their test mocks to import from the folder barrels.
3. **AC 3 — Zero cross-folder relative component imports (`../`) under `apps/web/src/components/`:** Replace `import SocialLinks from "../social-links/SocialLinks"` in `apps/web/src/components/shared/footer/Footer.tsx` with `import { SocialLinks } from "@src/components/shared/social-links"`. Note: `Footer.tsx` no longer imports `../../../../package.json` after `ICR-168`; only `Footer.test.tsx` still imports `../../../../package.json` (permitted because `apps/web/tsconfig.json` defines no alias for `apps/web/package.json`).
4. **AC 4 — Verification stack green:** `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` all pass from the worktree root.
5. **AC 5 — Zero visual or behavioral regression in `es-AR` or `en-US`:** No change to component behavior, props, markup, styling, or client/server boundaries; verified by unit tests, `pnpm build:local` (`design-system:check`), and post-merge staging QA spot-checks across both locales.

## Files to Add or Change

### Convert 6 default exports to named exports

- `apps/web/src/components/features/blog-post-details/BlogPostDetails.tsx` — `export default function BlogPostDetails` → `export function BlogPostDetails`.
- `apps/web/src/components/features/sermon-details/SermonDetails.tsx` — `export default async function SermonDetails` → `export async function SermonDetails`.
- `apps/web/src/components/features/info-community/InfoCommunity.tsx` — `export default function InfoCommunity` → `export function InfoCommunity`.
- `apps/web/src/components/shared/language-switcher/LanguageSwitcher.tsx` — `export default function LanguageSwitcher` → `export function LanguageSwitcher`.
- `apps/web/src/components/shared/social-links/SocialLinks.tsx` — `export default function SocialLinks` → `export function SocialLinks`.
- `apps/web/src/components/shared/bible-verse/BibleVerse.tsx` — `export default function BibleVerse` → `export function BibleVerse`.

### Add missing `index.ts` barrels (2)

- **Add** `apps/web/src/components/shared/consent-banner/index.ts` — `export { ConsentBanner } from "./ConsentBanner";`.
- **Add** `apps/web/src/components/shared/language-switcher/index.ts` — `export { LanguageSwitcher } from "./LanguageSwitcher";` and `export type { LanguageSwitcherProps } from "./LanguageSwitcher";`.

### Update `export { default as ... }` barrels (2)

- `apps/web/src/components/features/blog-post-details/index.ts` — `export { BlogPostDetails } from "./BlogPostDetails";` (keeping `AuthorInfo`, `LikeButton`, `ShareButton`, `PostActions`).
- `apps/web/src/components/features/sermon-details/index.ts` — `export { SermonDetails } from "./SermonDetails";` (keeping all existing named re-exports).

### Standardize `export * from` barrels to explicit named re-exports (14)

- `apps/web/src/components/shared/bible-verse/index.ts` — `export { BibleVerse } from "./BibleVerse";`
- `apps/web/src/components/shared/header/index.ts` — `export { Header } from "./Header";` + `export type { HeaderProps } from "./Header";`
- `apps/web/src/components/shared/json-ld/index.ts` — `export { JsonLd } from "./JsonLd";`
- `apps/web/src/components/shared/main-menu/index.ts` — `export { MainMenuMobile } from "./MainMenuMobile";` + `export type { MainMenuMobileProps } from "./MainMenuMobile";`
- `apps/web/src/components/shared/portal/index.ts` — `export { Portal } from "./Portal";`
- `apps/web/src/components/shared/social-links/index.ts` — `export { SocialLinks } from "./SocialLinks";` + `export type { SocialLinksProps } from "./SocialLinks";`
- `apps/web/src/components/shared/vercel-insights/index.ts` — `export { ConsentGatedVercelInsights } from "./ConsentGatedVercelInsights";`
- `apps/web/src/components/features/blog-section/index.ts` — `export { BlogSection } from "./BlogSection";`
- `apps/web/src/components/features/community-event/index.ts` — `export { CommunityEvent } from "./CommunityEvent";`
- `apps/web/src/components/features/contact-form/index.ts` — `export { ContactForm } from "./ContactForm";`
- `apps/web/src/components/features/creed-section/index.ts` — `export { CreedSection } from "./CreedSection";`
- `apps/web/src/components/features/info-community/index.ts` — `export { InfoCommunity } from "./InfoCommunity";`
- `apps/web/src/components/features/info-connect/index.ts` — `export { InfoConnect } from "./InfoConnect";`
- `apps/web/src/components/features/our-mission-cta/index.ts` — `export { OurMissionCta } from "./OurMissionCta";`

### Update component call sites to named barrel imports (7)

- `apps/web/src/app/[locale]/blog/[slug]/page.tsx` — `import { BlogPostDetails } from "@src/components/features/blog-post-details";`
- `apps/web/src/app/[locale]/community/page.tsx` — `import { InfoCommunity } from "@src/components/features/info-community";`
- `apps/web/src/app/[locale]/come-meet-us/page.tsx` — `import { InfoConnect } from "@src/components/features/info-connect";`
- `apps/web/src/app/[locale]/layout.tsx` — `import { ConsentBanner } from "@src/components/shared/consent-banner";`
- `apps/web/src/components/features/contact-form/ContactForm.tsx` — `import { BibleVerse } from "@src/components/shared/bible-verse";`
- `apps/web/src/components/shared/navbar/Navbar.tsx` — `import { LanguageSwitcher } from "@src/components/shared/language-switcher";`
- `apps/web/src/components/shared/footer/Footer.tsx` — `import { SocialLinks } from "@src/components/shared/social-links";` (removes the sole cross-folder `../` component import).

### Tests (add & update)

- **Add** `apps/web/src/component-conventions.test.ts` (`// @vitest-environment node`, mirroring `apps/web/src/design-tokens.test.ts`):
  1. Asserts zero `export default` statements in any non-test `.ts`/`.tsx` file under `apps/web/src/components/` — **fails on old code** on all 6 files (`BlogPostDetails.tsx`, `SermonDetails.tsx`, `InfoCommunity.tsx`, `LanguageSwitcher.tsx`, `SocialLinks.tsx`, `BibleVerse.tsx`).
  2. Asserts every directory under `apps/web/src/components/{ui,shared,features}/` contains an `index.ts` barrel using explicit named re-exports (no missing `index.ts`, no `export *`, no `export { default ... }`) — **fails on old code** on the 2 missing barrels (`consent-banner`, `language-switcher`), 2 `export { default as ... }` barrels, and 14 `export *` barrels.
  3. Asserts zero cross-folder relative `../` ES `import`/`export ... from` statements in non-test files under `apps/web/src/components/` (and permits only `package.json` `../` imports in test files) — **fails on old code** on `Footer.tsx:8` (`../social-links/SocialLinks`).
  4. Asserts no deep imports bypassing folder barrels for the standardized components (`BlogPostDetails`, `InfoCommunity`, `InfoConnect`, `LanguageSwitcher`, `SocialLinks`, `BibleVerse`, `ConsentBanner`) across `apps/web/src/app/` and `apps/web/src/components/` — **fails on old code** on `layout.tsx`, `blog/[slug]/page.tsx`, `community/page.tsx`, `come-meet-us/page.tsx`, `ContactForm.tsx`, `Navbar.tsx`, and `Footer.tsx`.
- **Update** `apps/web/src/app/[locale]/blog/[slug]/page.test.tsx` — update `vi.mock` from `@src/components/features/blog-post-details/BlogPostDetails` (`default: () => null`) to `@src/components/features/blog-post-details` (`BlogPostDetails: () => null`); **fails on old code** if page still imports default from deep path.
- **Update** `apps/web/src/app/[locale]/layout.metadata.test.ts` — update `vi.mock` from `@src/components/shared/consent-banner/ConsentBanner` to `@src/components/shared/consent-banner`; **fails on old code** because `consent-banner/index.ts` does not exist and `layout.tsx` imports the deep path.
- **Update** `apps/web/src/app/[locale]/layout.not-found.test.tsx` — update `vi.mock` from `@src/components/shared/consent-banner/ConsentBanner` to `@src/components/shared/consent-banner`; **fails on old code** for the same reason.
- **Update** `apps/web/src/components/features/sermon-details/SermonDetails.test.tsx` — `import { SermonDetails } from "./SermonDetails";`; **fails on old code** because `SermonDetails` is only default-exported.
- **Update** `apps/web/src/components/shared/bible-verse/BibleVerse.test.tsx` — `import { BibleVerse } from "./BibleVerse";`; **fails on old code** because `BibleVerse` is only default-exported.

## Assumptions

1. **Explicit named barrels are the single canonical barrel pattern across all 28 folders:** Converting the 14 existing `export * from` barrels alongside adding `consent-banner/index.ts`, `language-switcher/index.ts`, and updating `blog-post-details/index.ts` and `sermon-details/index.ts` aligns every folder under `apps/web/src/components/{ui,shared,features}/` with `packages/ui/src/components/*/index.ts` and the 10 existing explicit barrels (`preview-banner`, `footer`, `navbar`, `icon-card`, `motion`, `subscribe-banner`, `component-cta`, `our-mission-section`, `photo-grid`, `sermon-section`). Settled by AC 2, `## Original request` AC 3 ("Per-folder index/barrel files follow one consistent pattern"), and `packages/ui/src/components/*/index.ts`.
2. **`Footer.tsx` no longer imports `package.json`; `Footer.test.tsx` keeps its `../../../../package.json` import:** `ICR-168` (`b3757bc`) removed the version display and `package.json` import from `Footer.tsx` and added a regression assertion in `Footer.test.tsx:42` importing `../../../../package.json`. Because `apps/web/tsconfig.json` defines no alias reaching `apps/web/package.json`, `Footer.test.tsx`'s import is left untouched (and `SermonAudioPlayer.test.tsx` / `ConsentGatedVercelInsights.test.tsx` use `path.resolve(__dirname, ...)` for filesystem reads, not ES module imports). Settled by AC 3, `apps/web/tsconfig.json`, and `Footer.tsx`/`Footer.test.tsx` on `main`.
3. **Cross-feature deep imports from `sermon-details/` into `blog-post-details/` and `lib/content/` remain untouched:** `SermonDetails.tsx`, `SermonHeader.tsx`, `SermonByline.tsx`, `SermonInterpreter.tsx`, and `SermonDetails.test.tsx` deep-import `PostActions`, `AuthorInfo`, and `getInitials` from `@src/components/features/blog-post-details/{PostActions,AuthorInfo}`. Relocating those shared sub-components is explicitly out of scope (`ICR-102`), and `getInitials` is not part of `blog-post-details/index.ts`. Likewise, `apps/web/lib/content/rich-text/sermon-preset.tsx` sits inside sensitive path `apps/web/lib/content/**` (`yoke.config.json`) and is not edited, and `apps/web/src/app/api/subscribe/email.test.ts` imports a Server Action (`contactFormAction`), not a component. Settled by the ticket's Out of Scope section and `yoke.config.json`.
4. **Unused `MainMenuDesktop.tsx` stays untouched:** `apps/web/src/components/shared/main-menu/MainMenuDesktop.tsx` is not re-exported by `main-menu/index.ts` and is left as-is because dead-code deletion is out of scope (`ICR-30`). Settled by the ticket's Out of Scope section.
5. **No `.changeset/*.md` file:** `ICR-23` has commit type `chore`, which maps to no changeset under `docs/architecture/versioning.md`.
6. **Post-merge QA target is `staging` (`https://staging.idcredentor.org`):** `yoke.config.json` (`qa.apps` → `web`, `qa.depth.default: "standard"`) routes `apps/web`-only changes to post-merge staging QA with production hard-denied.

## Documents to update

- `docs/architecture/code-patterns-and-conventions.md`:
  - Add a row to `### ✅ Resolved since 2026-06-22 — do NOT re-fix` recording `ICR-23` (named exports for all `apps/web/src/components/`, explicit named `index.ts` barrels across all 28 folders, zero cross-folder `../` imports, enforced by `apps/web/src/component-conventions.test.ts`).
  - Update the `Still open` row (line 55) and `Finding → ticket map` (line 71) to mark `ICR-23` as `(done)`.
  - Update `§8.4 Exports` with a `> **Status 2026-12-24 (ICR-23): RESOLVED.**` note replacing the stale "The remaining five ... still use default exports" line.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

This change preserves behaviour: it converts six default component exports to named exports, adds two missing barrel files, standardizes component barrel re-exports to explicit named exports, and replaces one cross-folder relative import with a path-alias barrel import; rendered markup, props, styles, client/server module boundaries, routes, and runtime behaviour in both `es-AR` and `en-US` must not change.
