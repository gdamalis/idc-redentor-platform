# ICR-37: Public site (`apps/web`) design-system convergence, dark mode & legacy UI cleanup

## Acceptance criteria reading

1. **AC1 — `apps/web` ships a working, accessible light/dark theme toggle in desktop + mobile `Navbar` (both `es-AR` and `en-US`) and defaults to `system` with `disableTransitionOnChange`.**
   - `apps/web/src/app/[locale]/layout.tsx` and `apps/web/src/app/not-found.tsx` configure `next-themes` `ThemeProvider` with `attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange` (matching `apps/admin`).
   - `apps/web/src/app/not-found.tsx` and `apps/web/src/app/global-error.tsx` load `Outfit` (`--font-outfit`) and `Playfair_Display` (`--font-playfair`) instead of `Nunito_Sans`, satisfying the `packages/ui/src/tokens.css` font contract (`docs/architecture/design-system.md` §2).
   - Add `apps/web/src/components/shared/theme-toggle/{ThemeToggle.tsx,index.ts}` mirroring `apps/admin/src/components/theme/theme-toggle.tsx`: uses `useTheme()` (`resolvedTheme`, `setTheme`), defers icon/label rendering until mounted via `useEffect` (hydration-safe placeholder button with `aria-hidden` and `disabled`), toggles between `"light"` and `"dark"`, uses `@idcr/ui` `Button` (`size="icon"` for desktop icon mode; full-width row button for mobile menu mode) for pointer-aware hit targets (`>=44×44px` on mobile/coarse pointers, `>=36px` on desktop), and adapts styling for unscrolled hero overlay vs. scrolled/solid navbar states.
   - Add localized strings to both `apps/web/public/locales/es-AR.json` and `apps/web/public/locales/en-US.json` (key parity guarded by `apps/web/src/i18n/messages.test.ts`):
     - `theme.toggleLight`: `"Cambiar a modo claro"` / `"Switch to light mode"`
     - `theme.toggleDark`: `"Cambiar a modo oscuro"` / `"Switch to dark mode"`
     - `navbar.toggle-menu`: `"Abrir o cerrar menú"` / `"Toggle menu"` (replaces hardcoded English `aria-label="Toggle menu"` on the mobile menu button)
   - `apps/web/src/components/shared/navbar/Navbar.tsx`:
     - Mounts `<ThemeToggle isSolid={useSolidAppearance} />` in the desktop navigation bar alongside `LanguageSwitcher`.
     - Mounts `<ThemeToggle variant="menu" />` inside the expandable mobile menu drawer (preventing 375px top-bar crowding alongside logo + `LanguageSwitcher` + menu button, while guaranteeing `>=44px` mobile touch target with visible localized label and icon).
     - Upgrades mobile menu toggle and `LanguageSwitcher` trigger to pointer-aware `>=44px` mobile hit targets (`max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11`).
     - Fixes dark-mode logo legibility with zero hydration flash: unscrolled `overlay` renders `LOGO.light`; `solid` / scrolled renders `LOGO.default` (`block dark:hidden`) paired with `LOGO.light` (`hidden dark:block`), matching `not-found.tsx`.

2. **AC2 — Zero raw Tailwind gray/slate/red/green palette classes remain in `apps/web/src/components/` (except intentional media/overlay exceptions documented in code); `Divider` vertical variant renders visibly; `form.tsx` and `content/` dead files are deleted.**
   - Replace all raw Tailwind palette classes (`gray-*`, `slate-*`, `red-*`, `green-*`, `yellow-*`, `amber-*`, etc.) and dead undefined `primary-light` / `primary-navy` utilities across `apps/web/src/components/`, `apps/web/src/app/` (`error.tsx`, `global-error.tsx`, `not-found.tsx`), and `apps/web/lib/content/rich-text/presets.tsx` with semantic design-system tokens from `@idcr/ui/tokens.css`:
     - Surfaces & borders: `bg-background`, `bg-card`, `bg-muted`, `bg-muted/50`, `bg-popover`, `bg-accent`, `bg-secondary`, `border-border`, `ring-border`.
     - Text & icons: `text-foreground`, `text-card-foreground`, `text-popover-foreground`, `text-muted-foreground`, `text-primary`, `text-primary-foreground`, `text-secondary-foreground`.
     - Feedback & likes: `ContactForm` uses `@idcr/ui` `<Notice variant={state.success ? "success" : "error"}>`; `SubscribeBanner` uses `text-success-fg` / `text-destructive-text` and `@idcr/ui` `<Input>` + `<Button>`; `PreviewBanner` uses semantic warning tokens (`bg-background` outer + `border-warning-border bg-warning-bg text-warning-fg` inner, preserving `z-[60]` on `role="region"`); `LikeButton` uses `text-destructive-text`, `fill-destructive-text`, `hover:border-destructive/40 hover:bg-destructive/10 dark:hover:bg-destructive/15`; `Toast` close button uses `text-destructive-foreground/*`.
     - Dark footer without `slate-*`: `Footer` applies the `.dark` token scope class (`dark bg-background text-foreground border-t border-border`) so it retains the reverent deep navy (`#0f172a`) brand footer surface in light mode (keeping the CMS light logo legible and improving footer link/copyright contrast over old `text-slate-500` and light-mode `hover:text-primary`), while separating cleanly from `SubscribeBanner` (`bg-muted/60 dark:bg-card border-t border-border`) in dark mode; `SocialLinks` `variant="footer"` uses `bg-secondary text-secondary-foreground hover:bg-primary hover:text-primary-foreground` (and `variant="default"` uses `text-muted-foreground hover:text-foreground`).
     - `ComponentCta`: uses `bg-primary text-primary-foreground dark:bg-card dark:text-card-foreground dark:border-y dark:border-border` with semantic CTA pill (`bg-background text-primary hover:bg-background/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90`) so light mode keeps the brand-blue CTA band while dark mode avoids glaring sky-blue with failing white-on-light-blue contrast.
     - `OurMissionCta`: adds `text-primary-foreground` to the `bg-primary/90` welcome badge (fixing dark-mode white-on-light-blue contrast) and documents intentional photo-overlay `black/*` / `white/*` classes in code (likewise in `Navbar`, `PhotoGrid`, and `ShareButton`'s post preview card).
   - Unify `Typography` (`apps/web/src/components/ui/typography/Typography.tsx`):
     - Convert `type TypographyProps` → `interface TypographyProps`.
     - Replace `text-gray-*` / `border-gray-*` / `bg-gray-*` with semantic tokens (`text-foreground` for headings/body, `text-muted-foreground` for `caption`/`overline`, `bg-muted/50 border-border text-foreground/90` for `blockquote`).
     - Align font families with the brand ramp (`font-serif` on `h1`–`h3`; `font-sans` on `h4`–`h6`, `body*`, `caption`, `overline`; overridable via `cn()`).
     - Pull baked-in prose margins (`mt-7 mb-4 md:mt-8 md:mb-5` on `h2`, `mb-4` on `body`, `my-4` on `blockquote`) out of `Typography` and apply them in `articlePreset` (`apps/web/lib/content/rich-text/presets.tsx`), where article prose rhythm belongs.
     - Converge `SectionHeader` and `IconCard` to delegate headings to `Typography` with optional `headingAs` prop (`"h2"` default on `SectionHeader`, `"h3"` default on `IconCard`), and align `OurMissionSection` card headings (`text-card-foreground`) and `BlogSection` section header (`SectionHeader`).
   - Fix `Divider` (`apps/web/src/components/ui/divider/Divider.tsx`):
     - Replace `border-gray-200 dark:border-gray-700` with `border-border`.
     - Fix the invisible `variant="vertical"` defect (`design-system.md` §7): use `border-0 border-t border-border my-4 w-full` for horizontal and `border-0 border-l border-border mx-2 h-full min-h-4 w-px self-stretch` for vertical, with `aria-orientation={variant}`.
   - Converge remaining flat `apps/web/src/components/ui/` files to folder+barrel (`Component.tsx` + `index.ts`), `interface` props, named exports, and `cn()`:
     - Convert `LoadingSpinner.tsx` → `loading-spinner/{LoadingSpinner.tsx,index.ts}` (named export `LoadingSpinner`, `interface LoadingSpinnerProps`, `cn()`, semantic `text-current`/`fill-current` styling; update 2 callers: `ContactForm.tsx`, `SubscribeBanner.tsx`).
     - Convert `toast.tsx` → `toast/{Toast.tsx,index.ts}` and `toaster.tsx` → `toaster/{Toaster.tsx,index.ts}` (preserving the `@src/components/ui/toast` and `@src/components/ui/toaster` module specifiers so `layout.tsx`, `use-toast.ts`, and `layout.metadata.test.ts` resolve unchanged; pointer-aware hit target on `ToastClose`).
     - Update `container/Container.tsx` to `interface ContainerProps` and `cn()`.
   - Delete dead UI files with zero callers:
     - `apps/web/src/components/ui/form.tsx`
     - `apps/web/src/components/ui/content/` (`Content.tsx`, `index.ts`)
     - `apps/web/src/components/ui/dropdown/` (`Dropdown.tsx`, `index.ts`)

3. **AC3 — `@headlessui/react`, `@heroicons/react`, and unused `sonner` are completely removed from `apps/web/package.json` and `apps/web/src/`.**
   - Replace all 4 `@headlessui/react` callers:
     1. `components/ui/dropdown/Dropdown.tsx` → deleted; single caller `components/features/contact-form/formFields.tsx` (`getDropdownField`) migrated to `@idcr/ui` compound `Select` (`Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`) with `name={data.inputId}`, `required={data.required}`, `id={data.inputId}` on `SelectTrigger`, and `onValueChange={onChange}` so native `FormData` submission to `handleContactFormSubmission` works identically.
     2. `components/features/blog-post-details/ShareButton.tsx` → migrated to `@idcr/ui` `Dialog`, `DialogContent` (passing `closeLabel={t("close")}`), `DialogHeader`, `DialogTitle`, and `DialogDescription` (`className="sr-only"` to prevent Radix missing-description console warnings); keeps `useSyncExternalStore` hydration safety and preserves all `ShareButton.test.tsx` assertions.
     3. `components/shared/language-switcher/LanguageSwitcher.tsx` → migrated to `@idcr/ui` `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem` (`asChild` wrapping `next-intl` `Link`), `interface LanguageSwitcherProps`, and `lucide-react` `Globe` / `ChevronDown`.
     4. `components/shared/main-menu/MainMenuMobile.tsx` → rewritten as a clean semantic `<nav>` disclosure list using `cn()` and semantic tokens (zero `@headlessui/react`), and `MainMenuDesktop.tsx` updated to `cn()`, `interface`, and semantic tokens.
   - Replace all 8 `@heroicons/react` callers with `lucide-react` equivalents (or delete/reuse `@idcr/ui` built-in icons):
     - `Dropdown.tsx` (deleted)
     - `ShareButton.tsx` (`XMarkIcon` removed — handled by `@idcr/ui` `DialogContent` built-in Lucide `X`)
     - `LanguageSwitcher.tsx` (`GlobeAltIcon`, `ChevronDownIcon` → `Globe`, `ChevronDown`)
     - `SubscribeBanner.tsx` (`EnvelopeIcon` → `Mail`)
     - `CommunityEvent.tsx` (`ClockIcon`, `MapPinIcon` → `Clock`, `MapPin`)
     - `FeaturedImage.tsx` (`InformationCircleIcon` → `Info`)
     - `SermonAudioPlayer.tsx` (`PlayIcon`, `PauseIcon` → `Play`, `Pause` with `fill-current`; also lift play/pause and speed button touch targets to `>=44px` on mobile)
     - `LikeButton.tsx` (`HeartIcon` outline + solid → `Heart` from `lucide-react` with `fill-destructive-text` when liked; lift trigger height to `>=44px` on mobile)
   - Remove `@headlessui/react`, `@heroicons/react`, `sonner`, and orphaned `@radix-ui/react-slot` (sole caller was deleted `form.tsx`; `packages/ui` declares its own `@radix-ui/react-slot` dep) from `apps/web/package.json` and refresh `pnpm-lock.yaml` via `pnpm install`. Keep `@radix-ui/react-toast` and `class-variance-authority` because the settled Radix toast implementation remains in `apps/web/src/components/ui/toast/`.

4. **AC4 — Browser visual QA (light + dark, desktop + mobile) captures screenshots across `/`, `/who-is-jesus`, `/community`, `/come-meet-us`, `/blog`, `/blog/[slug]`, `/predicas`, and `/predicas/[slug]` (plus `/not-found`) and confirms: crisp dark-mode surface hierarchy, visible navbar logo in both scrolled and unscrolled states, WCAG AA contrast, zero console/hydration errors, and `>=44px` mobile touch targets.**
   - During implementation (before the verification gate), run a browser-driven visual review in both light and dark modes at desktop (`1440px`) and mobile (`375px`) across all listed routes (against a local dev/production server or preview when content DB is available; and full live visual QA runs on Vercel `preview` / `staging` in the acceptance stage).
   - Confirm every surface listed in Scope item 1: `Navbar` (overlay unscrolled + scrolled solid, `LOGO.default` vs `LOGO.light`, desktop + mobile menu `ThemeToggle`), `Footer`, `Hero`/`OurMissionCta` overlays, `CreedSection`, `CommunityEvent`, `InfoConnect`, `BlogPostCard`/`BlogPostDetails`, `SermonCard`/`SermonDetails`/`SermonAudioPlayer`, `SubscribeBanner`, `ContactForm`, `ConsentBanner`, and `not-found`.
   - Confirm WCAG AA contrast (`>=4.5:1` text, `>=3:1` graphical), clean surface separation (`background` vs `card` vs `muted`), zero console/hydration errors, and `>=44px` mobile touch targets on interactive controls.

5. **AC5 — `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` are green.**
   - All four local workspace verification commands pass cleanly from repo root.
   - Add `.changeset/icr-37-web-design-system-dark-mode.md` with `"@idcr/web": minor` (per `docs/architecture/versioning.md` for `feat`).

---

## Files to add or change, and tests

### Production files

**1. Dependencies & lockfile:**

- `apps/web/package.json` — remove `@headlessui/react`, `@heroicons/react`, `sonner`, and orphaned `@radix-ui/react-slot`.
- `pnpm-lock.yaml` — refreshed via `pnpm install` (required for Vercel `--frozen-lockfile`).

**2. Theme provider, fonts, i18n & error/not-found routes:**

- `apps/web/src/app/[locale]/layout.tsx` — update `ThemeProvider` to `defaultTheme="system" enableSystem disableTransitionOnChange`.
- `apps/web/src/app/not-found.tsx` — switch `Nunito_Sans` → `Outfit` + `Playfair_Display`, update `ThemeProvider` to `defaultTheme="system" enableSystem disableTransitionOnChange`, apply semantic surface/card/button tokens (`bg-background`, `bg-card`, `border-border`, `text-primary-foreground`, mobile `min-h-11`).
- `apps/web/src/app/[locale]/error.tsx` — replace `gray-*` classes and hardcoded logo strings with semantic tokens (`bg-background`, `bg-card`, `border-border`, `text-foreground`, `text-muted-foreground`, `text-primary-foreground`, `hover:bg-accent`), `LOGO.default100` / `LOGO.light100`, and pointer-aware button/link touch targets.
- `apps/web/src/app/global-error.tsx` — switch `Nunito_Sans` → `Outfit` + `Playfair_Display`, use `LOGO.default100` / `LOGO.light100` and semantic tokens (`bg-background`, `bg-card`, `border-border`, `text-foreground`, `text-muted-foreground`, `text-primary-foreground`).
- `apps/web/public/locales/es-AR.json` — add `theme.toggleLight`, `theme.toggleDark`, `navbar.toggle-menu`.
- `apps/web/public/locales/en-US.json` — add `theme.toggleLight`, `theme.toggleDark`, `navbar.toggle-menu`.

**3. New `ThemeToggle` & Navbar / Navigation / Shared chrome:**

- `apps/web/src/components/shared/theme-toggle/ThemeToggle.tsx` + `index.ts` (new) — accessible hydration-safe light/dark toggle using `next-themes`, `lucide-react` (`Sun`, `Moon`), and `@idcr/ui` `Button` (`variant="icon"` for desktop navbar with overlay/solid styling; `variant="menu"` for mobile menu row with localized label + icon and `>=44px` height).
- `apps/web/src/components/shared/navbar/Navbar.tsx` — add desktop + mobile-menu `ThemeToggle`, dark-mode `LOGO.light` in solid state (`dark:hidden` / `hidden dark:block`), localized mobile menu button `aria-label` with `>=44×44px` mobile hit target, and document intentional unscrolled hero-overlay classes.
- `apps/web/src/components/shared/language-switcher/LanguageSwitcher.tsx` — replace `@headlessui/react` + `@heroicons/react` + raw `bg-white`/`gray-*` with `@idcr/ui` `DropdownMenu*` + `lucide-react` (`Globe`, `ChevronDown`), `interface LanguageSwitcherProps`, `aria-label`, and pointer-aware mobile touch target.
- `apps/web/src/components/shared/main-menu/MainMenuMobile.tsx` — replace `@headlessui/react` `DisclosurePanel`/`DisclosureButton` and `gray-*` classes with semantic `<nav>` disclosure markup, `cn()`, `interface`, and semantic tokens.
- `apps/web/src/components/shared/main-menu/MainMenuDesktop.tsx` — replace template literals, `type`, and `gray-*` classes with `cn()`, `interface`, and semantic tokens.
- `apps/web/src/components/shared/footer/Footer.tsx` — replace `slate-*` classes with `.dark` token scope (`dark bg-background text-foreground border-t border-border`, `text-muted-foreground`, `hover:text-primary`, `border-border`).
- `apps/web/src/components/shared/social-links/SocialLinks.tsx` — replace `slate-800` / `gray-*` with semantic tokens (`bg-secondary text-secondary-foreground hover:bg-primary hover:text-primary-foreground` for footer; `text-muted-foreground hover:text-foreground` for default), `interface`, `cn()`, and `>=44px` mobile tap area.
- `apps/web/src/components/shared/subscribe-banner/SubscribeBanner.tsx` — replace `@heroicons/react` `EnvelopeIcon` → `lucide-react` `Mail`, replace all `gray-*`/`slate-*`/`green-*`/`red-*`/`primary-light`/`primary-navy` classes with semantic tokens + `@idcr/ui` `Input` & `Button`, update `LoadingSpinner` import to `@src/components/ui/loading-spinner`.
- `apps/web/src/components/shared/consent-banner/ConsentBanner.tsx` — remove dead `dark:bg-primary-light/10 dark:text-primary-light`.
- `apps/web/src/components/shared/header/Header.tsx` — add explicit `text-foreground` on gradient `<h1>`, replace `bg-white/50`/`gray-*`/`yellow-300` in image variant with semantic tokens, convert `type` → `interface`, use `cn()`.
- `apps/web/src/components/shared/bible-verse/BibleVerse.tsx` — replace `text-gray-900` / `dark:text-gray-300` with `text-foreground` / `text-muted-foreground`, use `cn()`.
- `apps/web/src/components/shared/preview-banner/PreviewBanner.tsx` — replace `amber-*` palette classes with semantic warning tokens (`bg-background` outer preserving `z-[60]` on `role="region"`, inner `border-b border-warning-border bg-warning-bg text-warning-fg`, exit button using semantic warning/accent tokens).

**4. `apps/web/src/components/ui/` convergence & dead-code removal:**

- **Delete:**
  - `apps/web/src/components/ui/form.tsx`
  - `apps/web/src/components/ui/content/Content.tsx` + `index.ts`
  - `apps/web/src/components/ui/dropdown/Dropdown.tsx` + `index.ts`
  - Flat files replaced by folder+barrel: `apps/web/src/components/ui/LoadingSpinner.tsx`, `apps/web/src/components/ui/toast.tsx`, `apps/web/src/components/ui/toaster.tsx`
- **Add / convert:**
  - `apps/web/src/components/ui/loading-spinner/{LoadingSpinner.tsx,index.ts}` — named export `LoadingSpinner`, `interface LoadingSpinnerProps`, `cn()`, semantic color tokens.
  - `apps/web/src/components/ui/toast/{Toast.tsx,index.ts}` — folder+barrel, replace `red-*` on `ToastClose` with `destructive-foreground/*`, pointer-aware close hit target.
  - `apps/web/src/components/ui/toaster/{Toaster.tsx,index.ts}` — folder+barrel importing from `@src/components/ui/toast`.
- **Update:**
  - `apps/web/src/components/ui/divider/Divider.tsx` — `border-border`, visible vertical variant (`w-px border-0 border-l border-border mx-2 h-full min-h-4 self-stretch`), horizontal (`w-full border-0 border-t border-border my-4`), `aria-orientation={variant}`.
  - `apps/web/src/components/ui/typography/Typography.tsx` — `interface TypographyProps`, semantic tokens only, `font-serif` on `h1`–`h3` and `font-sans` on `h4`–`h6`/body/caption/overline, baked-in margins pulled out.
  - `apps/web/src/components/ui/container/Container.tsx` — `interface ContainerProps`, `cn()`.
  - `apps/web/src/components/ui/icon-card/IconCard.tsx` — delegate heading to `Typography` (`headingAs?: "h2" | "h3" | "h4"`, default `"h3"`, `text-card-foreground`), update JSDoc.
  - `apps/web/src/components/ui/section-header/SectionHeader.tsx` — delegate heading to `Typography` (`headingAs?: "h1" | "h2" | "h3"`, default `"h2"`), `cn()` + optional `className`.

**5. Feature components & rich-text presets:**

- `apps/web/lib/content/rich-text/presets.tsx` — replace `text-gray-700 dark:text-gray-300` (`infoConnectPreset`) and `dark:text-white` (`infoCommunityPreset`) with `text-foreground`; add prose spacing classes (`mt-7 mb-4 md:mt-8 md:mb-5` on `h2`, `mb-4` on `body`, `my-4` on `blockquote`) to `articlePreset` now that baked-in margins moved out of `Typography`.
- `apps/web/src/components/features/contact-form/formFields.tsx` — replace `Dropdown` with `@idcr/ui` `Select` (`Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`), passing `name={data.inputId}`, `required={data.required}`, `id={data.inputId}`, and `onValueChange={onChange}`; convert `type Field` → `interface Field`.
- `apps/web/src/components/features/contact-form/ContactForm.tsx` — replace `green-*` / `red-*` feedback box with `@idcr/ui` `<Notice variant={state.success ? "success" : "error"}>`, update `LoadingSpinner` import to `@src/components/ui/loading-spinner` (`{ LoadingSpinner }`), remove `text-white` on `LoadingSpinner` (inherits `text-primary-foreground`).
- `apps/web/src/components/features/blog-post-details/ShareButton.tsx` — migrate from `@headlessui/react` `Dialog` + `@heroicons/react` `XMarkIcon` to `@idcr/ui` `Dialog` / `DialogContent` (`closeLabel={t("close")}`) / `DialogHeader` / `DialogTitle` / `DialogDescription` (`sr-only`); lift trigger and share option tap targets to `>=44px` on mobile; document intentional photo-overlay classes on the preview card.
- `apps/web/src/components/features/blog-post-details/LikeButton.tsx` — replace `@heroicons/react` `HeartIcon` with `lucide-react` `Heart`, replace all `red-*` classes with semantic `destructive-text` / `destructive/*` tokens, lift trigger height to `>=44px` on mobile.
- `apps/web/src/components/features/blog-post-details/FeaturedImage.tsx` — replace `@heroicons/react` `InformationCircleIcon` → `lucide-react` `Info`, replace `gray-*` with `bg-muted` / `text-muted-foreground`, convert `type` → `interface`.
- `apps/web/src/components/features/blog-post-details/AuthorInfo.tsx` — replace `text-gray-500` / `dark:text-gray-300` with `text-muted-foreground` / `text-foreground`.
- `apps/web/src/components/features/blog-post-details/RelatedArticles.tsx` — replace `gray-500` / `gray-300` / `fill-gray-*` with `text-muted-foreground` / `fill-muted-foreground`.
- `apps/web/src/components/features/blog-section/BlogSection.tsx` — reuse `SectionHeader` for the section header when `showHeader` is true.
- `apps/web/src/components/features/community-event/CommunityEvent.tsx` — replace `@heroicons/react` `ClockIcon`/`MapPinIcon` → `lucide-react` `Clock`/`MapPin`, replace `bg-white`/`slate-*`/`gray-*`/`primary-light` with semantic tokens (`bg-background`, `text-foreground`, `text-muted-foreground`, `ring-border`, `bg-primary/10 text-primary`).
- `apps/web/src/components/features/info-connect/InfoConnect.tsx` — replace `bg-gray-50 dark:bg-slate-900/50` with `bg-muted/50`.
- `apps/web/src/components/features/component-cta/ComponentCta.tsx` — dark-mode-safe semantic CTA (`bg-primary text-primary-foreground dark:bg-card dark:text-card-foreground dark:border-y dark:border-border`) and semantic pill button with `>=44px` mobile hit target.
- `apps/web/src/components/features/our-mission-cta/OurMissionCta.tsx` — add `text-primary-foreground` to the `bg-primary/90` welcome pill; document intentional photo-overlay `black/*`/`white/*` classes.
- `apps/web/src/components/features/our-mission-section/OurMissionSection.tsx` — align card `<h3>` to `Typography` (`text-card-foreground`).
- `apps/web/src/components/features/photo-grid/PhotoGrid.tsx` — convert `type` → `interface`; document intentional photo-overlay `from-black/60` / `text-white`.
- `apps/web/src/components/features/sermon-details/SermonAudioPlayer.tsx` — replace `@heroicons/react` `PlayIcon`/`PauseIcon` → `lucide-react` `Play`/`Pause` (`fill-current`); add pointer-aware `>=44px` mobile hit targets on play/pause and speed buttons.
- `apps/web/src/components/features/sermon-details/RelatedSermons.tsx`, `SermonByline.tsx`, `SermonInterpreter.tsx` — replace `gray-*` classes with `text-muted-foreground` / `text-foreground`.

**6. Changeset:**

- `.changeset/icr-37-web-design-system-dark-mode.md` — `"@idcr/web": minor`.

### Tests, and how each fails on the old code

- **`apps/web/vitest.setup.ts`** (updated) — add jsdom polyfills (`hasPointerCapture`, `setPointerCapture`, `releasePointerCapture`, `scrollIntoView`, `ResizeObserver`) required by Radix `Select` and `DropdownMenu` tests (mirroring `packages/ui/vitest.setup.ts`).
- **`apps/web/src/design-tokens.test.ts`** (expanded) — adds four source-tree invariant assertions:
  1. Zero raw Tailwind palette classes (`(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|outline|fill|stroke)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}`) in `apps/web/src/components/`, `apps/web/src/app/`, and `apps/web/lib/content/rich-text/presets.tsx`. _Fails on old code:_ ~70 matches across 25+ files.
  2. Zero undefined `primary-light` / `primary-navy` utilities in `apps/web/src/`. _Fails on old code:_ 6 matches across `CommunityEvent`, `SubscribeBanner`, and `ConsentBanner`.
  3. Zero `@headlessui/react`, `@heroicons/react`, or `sonner` imports in `apps/web/src/`, none of those 3 packages (nor `@radix-ui/react-slot`) in `apps/web/package.json`, dead `ui/form.tsx`, `ui/content/`, `ui/dropdown/` absent, and zero flat `.tsx` files directly under `apps/web/src/components/ui/`. _Fails on old code:_ all 3 deps present, 12+ legacy imports, dead & flat files exist.
  4. `apps/web/src/app/[locale]/layout.tsx` and `apps/web/src/app/not-found.tsx` both pass `defaultTheme="system"`, `enableSystem`, and `disableTransitionOnChange` to `ThemeProvider`, and `not-found.tsx` / `global-error.tsx` do not import `Nunito_Sans`. _Fails on old code:_ both pass `defaultTheme="light"` without `disableTransitionOnChange`, and both error/404 pages load `Nunito_Sans`.
- **`apps/web/src/components/shared/theme-toggle/ThemeToggle.test.tsx`** (new) — tests `ThemeToggle` in both `es-AR` and `en-US` across light/dark resolved themes, click toggling via `setTheme`, localized `aria-label`s, icon and menu variants, and pointer-aware hit-target classes (`max-md:min-h-11`, `pointer-coarse:min-h-11`). _Fails on old code:_ module does not exist.
- **`apps/web/src/components/shared/navbar/Navbar.test.tsx`** (new) — tests `Navbar` in `overlay` and `solid` variants across `es-AR` and `en-US`: asserts desktop `ThemeToggle`, mobile-menu `ThemeToggle` after opening menu, dark-mode logo swap (`LOGO.default` `dark:hidden` + `LOGO.light` `hidden dark:block`) in solid state vs `LOGO.light` in overlay state, `LanguageSwitcher` rendered via `@idcr/ui` `DropdownMenu`, and `>=44px` mobile menu button hit-target classes. _Fails on old code:_ `Navbar` has no `ThemeToggle`, no dark-mode `LOGO.light` in solid state, and uses Headless UI `LanguageSwitcher`.
- **`apps/web/src/components/ui/divider/Divider.test.tsx`** (new) — tests horizontal (`border-border`, `border-t`, `w-full`, `aria-orientation="horizontal"`, zero `border-gray-*`) and vertical (`border-border`, `border-l`, explicit `w-px`, `aria-orientation="vertical"`) variants. _Fails on old code:_ uses `border-gray-200 dark:border-gray-700`, omits `w-px`/`border-l` on vertical, and omits `aria-orientation`.
- **`apps/web/src/components/ui/typography/Typography.test.tsx`** (new) — tests semantic color tokens (zero `gray-*`), `font-serif` on `h1`–`h3` and `font-sans` on body variants, and absence of baked-in `mt-7`/`mb-4`/`my-4` margins on `h2`/`body`/`blockquote`. _Fails on old code:_ renders `text-gray-900`/`bg-gray-50`/`border-gray-400`, lacks `font-serif` on `h1`–`h3`, and bakes `mt-7 mb-4` / `mb-4` / `my-4` into the primitive.
- **`apps/web/src/components/features/contact-form/formFields.test.tsx`** (new) — tests `getDropdownField` inside a `<form>`: opens `@idcr/ui` Radix `Select`, selects an option, confirms `onChange` fires, and asserts `new FormData(form).get(inputId)` carries the selected value. _Fails on old code:_ `formFields.tsx` renders Headless UI `Listbox` (`Dropdown`) rather than Radix `Select`.
- **Existing tests verified without regression:** `ShareButton.test.tsx` (hydration + Radix `Dialog` + `closeLabel={t("close")}`), `layout.metadata.test.ts` (`vi.mock("@src/components/ui/toaster")`), `i18n/messages.test.ts` (locale key parity), `PreviewBanner.test.tsx`, `SermonAudioPlayer.test.tsx`, `CommunityEvent.test.tsx`, `BibleVerse.test.tsx`, `AuthorInfo.test.tsx`, `error.test.tsx`.

---

## Assumptions

1. **Rewrite `shared/main-menu/MainMenuMobile.tsx` without `@headlessui/react` (and clean up `MainMenuDesktop.tsx`) rather than deleting `shared/main-menu/`.** Although neither file has active callers today (`Navbar.tsx` renders nav links inline), ticket Scope item 3 explicitly instructs replacing `MainMenuMobile` with a clean semantic disclosure/sheet, whereas Scope items 2–3 explicitly list `form.tsx`, `content/`, and `dropdown/` for deletion. Rewriting `MainMenuMobile` and converging `MainMenuDesktop` onto semantic tokens satisfies Scope item 3, AC 2, and AC 3 literally without silently removing an un-deprecated module. Settled by ticket Scope items 2–3 and AC 2–3.
2. **Remove orphaned `@radix-ui/react-slot` from `apps/web/package.json`, while keeping `@radix-ui/react-toast` and `class-variance-authority`.** `apps/web/src/components/ui/form.tsx` is the sole importer of `@radix-ui/react-slot` in `apps/web`; once `form.tsx` is deleted per Scope item 2 / AC 2, `apps/web` no longer imports it directly (`packages/ui` declares its own `@radix-ui/react-slot` dependency). `@radix-ui/react-toast` and `class-variance-authority` remain direct imports of `apps/web/src/components/ui/toast/Toast.tsx`. Settled by `docs/architecture/design-system.md` §6 and grep of `apps/web/src/`.
3. **Place mobile `ThemeToggle` inside the expandable mobile menu drawer (not the 375px top bar).** At 375px viewport width, the mobile navbar top bar already holds the church logo + two-line brand name (~215px), `LanguageSwitcher` (~76px), and the 44px hamburger menu button — adding a third 44px control to the top bar would crowd or wrap the brand header. Placing a labeled, `>=44px`-tall `ThemeToggle` inside the expandable mobile menu matches Scope item 1 ("desktop + mobile menu") and AC 1/4 cleanly. Settled by Scope item 1, AC 1, AC 4, and inspection of `Navbar.tsx`.
4. **Use the `.dark` token scope on `Footer` (`dark bg-background text-foreground border-t border-border`) rather than hardcoded `slate-*` classes.** `tokens.css` defines `.dark --background` as `222 47% 11%` (`#0f172a`, identical to `slate-900`), `.dark --muted-foreground` as `215 20.2% 65.1%` (clearing WCAG AA contrast over `#0f172a`, fixing old `text-slate-500`), and `.dark --primary` as `210 90% 60%` (clearing WCAG AA on hover, fixing old light-mode `hover:text-primary` on dark navy). This eliminates all `slate-*` classes per AC 2 while preserving the church's dark footer aesthetic in light mode and keeping the CMS light footer logo legible in both modes. Settled by `packages/ui/src/tokens.css`, AC 2, and AC 4.
5. **Apply `Outfit` + `Playfair_Display` to `not-found.tsx` and `global-error.tsx` (retiring `Nunito_Sans`).** `docs/architecture/design-system.md` §2 states that `tokens.css` relies on every consumer injecting `--font-outfit` and `--font-playfair`, and AC 4 / Scope item 1 inspect `/not-found` in both themes. Settled by `docs/architecture/design-system.md` §2 and Scope item 1.
6. **Changeset bump is `"@idcr/web": minor`.** `commitType` is `feat` (new public-site dark mode and theme toggle), and `packages/ui` is untouched (`ICR-241` is out of scope). Settled by `docs/architecture/versioning.md`.

---

## Documents to update

- `docs/architecture/design-system.md` — update §3a (`form.tsx` deleted as dead code in `ICR-37`), §4 ("Current reality" — `apps/web` dark mode & UI convergence complete, dead files removed, remaining web-local UI primitives in folder+barrel layout), §5 migration table (`Dropdown` removed, `Divider` fixed, `Toast`/`Typography`/`Container`/`IconCard`/`SectionHeader` converged in `apps/web`), §6 (`@radix-ui/react-slot` removed from `apps/web/package.json`), and §7 (mark `Divider` vertical variant defect fixed in `ICR-37` and remove from open defects).
- `docs/architecture/code-patterns-and-conventions.md` — update status notes referencing `Content.tsx`, `form.tsx`, `LoadingSpinner.tsx`, `Divider`, `Header.tsx`/`MainMenuDesktop.tsx` template literals, `IconCard`/`SectionHeader` heading order, and `@headlessui/react` / `@heroicons/react` / `sonner`.
- `CLAUDE.md` — update the UI stack line (`CLAUDE.md:147`) to remove Headless UI and Heroicons (`@idcr/ui (Radix UI) + Lucide + Framer Motion`).

---

## Production steps

### At release time

None.

### Not at release time

None.
