# ICR-37 plan: public site (`apps/web`) design-system convergence, dark mode & legacy UI cleanup

Follows [ICR-37-public-site-apps-web-design.md](./ICR-37-public-site-apps-web-design.md). Every checkpoint runs inside the `ICR-37` worktree and keeps commits small, green, and conventional (`<= 100` char headers).

## 1. Add Radix jsdom test polyfills and red unit/invariant tests

- **Files touched:**
  - `apps/web/vitest.setup.ts` (add `hasPointerCapture`, `setPointerCapture`, `releasePointerCapture`, `scrollIntoView`, `ResizeObserver` polyfills matching `packages/ui/vitest.setup.ts`)
  - `apps/web/src/design-tokens.test.ts` (add palette-class ban, `primary-light`/`primary-navy` ban, legacy dep/import & dead/flat UI file assertions, and `ThemeProvider`/font assertions)
  - `apps/web/src/components/shared/theme-toggle/ThemeToggle.test.tsx` (new)
  - `apps/web/src/components/shared/navbar/Navbar.test.tsx` (new)
  - `apps/web/src/components/ui/divider/Divider.test.tsx` (new)
  - `apps/web/src/components/ui/typography/Typography.test.tsx` (new)
  - `apps/web/src/components/features/contact-form/formFields.test.tsx` (new)
- **Verification:**
  - Run `pnpm --filter @idcr/web test -- src/design-tokens.test.ts src/components/shared/theme-toggle/ThemeToggle.test.tsx src/components/shared/navbar/Navbar.test.tsx src/components/ui/divider/Divider.test.tsx src/components/ui/typography/Typography.test.tsx src/components/features/contact-form/formFields.test.tsx` and confirm every new test fails on the old code (red proof).
- **Commit:** `test(ICR-37): add red design-token, dark-mode, and UI convergence tests`

## 2. Enable system dark mode, fonts, localized theme strings, `ThemeToggle`, and `Navbar` dark-mode updates

- **Files touched:**
  - `apps/web/src/app/[locale]/layout.tsx` (`ThemeProvider` → `defaultTheme="system" enableSystem disableTransitionOnChange`)
  - `apps/web/src/app/not-found.tsx` (`Outfit` + `Playfair_Display`, `ThemeProvider` `defaultTheme="system" enableSystem disableTransitionOnChange`, semantic surface/card/button tokens)
  - `apps/web/src/app/[locale]/error.tsx` (semantic tokens, `LOGO.default100`/`LOGO.light100`, pointer-aware hit targets)
  - `apps/web/src/app/global-error.tsx` (`Outfit` + `Playfair_Display`, `LOGO.default100`/`LOGO.light100`, semantic tokens)
  - `apps/web/public/locales/es-AR.json` (`theme.toggleLight`, `theme.toggleDark`, `navbar.toggle-menu`)
  - `apps/web/public/locales/en-US.json` (`theme.toggleLight`, `theme.toggleDark`, `navbar.toggle-menu`)
  - `apps/web/src/components/shared/theme-toggle/{ThemeToggle.tsx,index.ts}` (new)
  - `apps/web/src/components/shared/navbar/Navbar.tsx` (desktop + mobile-menu `ThemeToggle`, dark-mode `LOGO.light` in solid state via `dark:hidden` / `hidden dark:block`, `>=44px` mobile hit targets, localized menu button label)
- **Verification:**
  - `pnpm --filter @idcr/web test -- src/i18n/messages.test.ts src/app/\[locale\]/layout.metadata.test.ts src/app/\[locale\]/error.test.tsx src/components/shared/theme-toggle/ThemeToggle.test.tsx src/components/shared/navbar/Navbar.test.tsx` (note: `Navbar.test.tsx` passes once `LanguageSwitcher` also moves to `@idcr/ui` in Checkpoint 4; verify `ThemeToggle.test.tsx`, `messages.test.ts`, `error.test.tsx`, `layout.metadata.test.ts` pass here).
  - `pnpm --filter @idcr/web type-check && pnpm --filter @idcr/web lint`.
- **Commit:** `feat(ICR-37): enable system dark mode, add ThemeToggle, and update Navbar logo`

## 3. Converge `apps/web/src/components/ui/` primitives, fix `Divider`, and delete dead UI files

- **Files touched:**
  - Delete `apps/web/src/components/ui/form.tsx`
  - Delete `apps/web/src/components/ui/content/{Content.tsx,index.ts}`
  - Replace `apps/web/src/components/ui/LoadingSpinner.tsx` → `apps/web/src/components/ui/loading-spinner/{LoadingSpinner.tsx,index.ts}`
  - Replace `apps/web/src/components/ui/toast.tsx` → `apps/web/src/components/ui/toast/{Toast.tsx,index.ts}` (semantic destructive-foreground close button, pointer-aware close hit target)
  - Replace `apps/web/src/components/ui/toaster.tsx` → `apps/web/src/components/ui/toaster/{Toaster.tsx,index.ts}`
  - `apps/web/src/components/ui/divider/Divider.tsx` (semantic `border-border`, visible `variant="vertical"` with `w-px border-0 border-l`, `aria-orientation`)
  - `apps/web/src/components/ui/typography/Typography.tsx` (`interface TypographyProps`, semantic tokens, `font-serif`/`font-sans` ramp, baked-in margins pulled out)
  - `apps/web/src/components/ui/container/Container.tsx` (`interface ContainerProps`, `cn()`)
  - `apps/web/src/components/ui/icon-card/IconCard.tsx` (delegate heading to `Typography`, `headingAs` prop, update JSDoc)
  - `apps/web/src/components/ui/section-header/SectionHeader.tsx` (delegate heading to `Typography`, `headingAs` prop, `cn()`)
  - `apps/web/lib/content/rich-text/presets.tsx` (move prose margins into `articlePreset`, replace `gray-*` / `dark:text-white` with `text-foreground`)
  - Update `LoadingSpinner` imports in `apps/web/src/components/features/contact-form/ContactForm.tsx` and `apps/web/src/components/shared/subscribe-banner/SubscribeBanner.tsx`
- **Verification:**
  - `pnpm --filter @idcr/web test -- src/components/ui/divider/Divider.test.tsx src/components/ui/typography/Typography.test.tsx src/app/\[locale\]/layout.metadata.test.ts` passes.
  - `pnpm --filter @idcr/web type-check && pnpm --filter @idcr/web lint`.
- **Commit:** `refactor(ICR-37): converge web UI primitives, fix vertical Divider, delete dead files`

## 4. Retire `@headlessui/react`, `@heroicons/react`, `sonner`, and orphaned `@radix-ui/react-slot`

- **Files touched:**
  - Delete `apps/web/src/components/ui/dropdown/{Dropdown.tsx,index.ts}`
  - `apps/web/src/components/features/contact-form/formFields.tsx` (migrate `Dropdown` → `@idcr/ui` `Select` with `name`, `id`, `required`, `onValueChange`; `interface Field`)
  - `apps/web/src/components/features/blog-post-details/ShareButton.tsx` (migrate Headless UI `Dialog` + `XMarkIcon` → `@idcr/ui` `Dialog` / `DialogContent closeLabel={t("close")}` / `DialogHeader` / `DialogTitle` / `DialogDescription`, `>=44px` mobile hit targets, document photo overlay)
  - `apps/web/src/components/shared/language-switcher/LanguageSwitcher.tsx` (migrate Headless UI `Menu` + Heroicons → `@idcr/ui` `DropdownMenu*` + Lucide `Globe`/`ChevronDown`, `interface`, `aria-label`, `>=44px` mobile hit target)
  - `apps/web/src/components/shared/main-menu/MainMenuMobile.tsx` (semantic `<nav>` disclosure without Headless UI, `cn()`, `interface`, semantic tokens)
  - `apps/web/src/components/shared/main-menu/MainMenuDesktop.tsx` (`cn()`, `interface`, semantic tokens)
  - `apps/web/src/components/shared/subscribe-banner/SubscribeBanner.tsx` (`EnvelopeIcon` → Lucide `Mail`)
  - `apps/web/src/components/features/community-event/CommunityEvent.tsx` (`ClockIcon`/`MapPinIcon` → Lucide `Clock`/`MapPin`)
  - `apps/web/src/components/features/blog-post-details/FeaturedImage.tsx` (`InformationCircleIcon` → Lucide `Info`, `interface`)
  - `apps/web/src/components/features/sermon-details/SermonAudioPlayer.tsx` (`PlayIcon`/`PauseIcon` → Lucide `Play`/`Pause` with `fill-current`, `>=44px` mobile hit targets)
  - `apps/web/src/components/features/blog-post-details/LikeButton.tsx` (`HeartIcon` → Lucide `Heart`, semantic `destructive-text` / `destructive/*`, `>=44px` mobile hit target)
  - `apps/web/package.json` (remove `@headlessui/react`, `@heroicons/react`, `sonner`, `@radix-ui/react-slot`)
  - `pnpm-lock.yaml` (refreshed via `pnpm install`)
- **Verification:**
  - `pnpm install` refreshes `pnpm-lock.yaml` cleanly.
  - `pnpm --filter @idcr/web test -- src/components/features/blog-post-details/ShareButton.test.tsx src/components/features/contact-form/formFields.test.tsx src/components/shared/navbar/Navbar.test.tsx src/components/features/sermon-details/SermonAudioPlayer.test.tsx src/components/features/community-event/CommunityEvent.test.tsx` passes.
  - `pnpm --filter @idcr/web type-check && pnpm --filter @idcr/web lint`.
- **Commit:** `refactor(ICR-37): retire @headlessui/react, @heroicons/react, and sonner in apps/web`

## 5. Migrate all remaining hardcoded palette classes & dark-mode surfaces onto semantic tokens

- **Files touched:**
  - `apps/web/src/components/shared/footer/Footer.tsx` (`.dark bg-background text-foreground border-t border-border`, semantic link/copyright tokens)
  - `apps/web/src/components/shared/social-links/SocialLinks.tsx` (semantic tokens, `interface`, `cn()`, `>=44px` mobile tap target)
  - `apps/web/src/components/shared/subscribe-banner/SubscribeBanner.tsx` (semantic band `bg-muted/60 dark:bg-card border-t border-border`, `@idcr/ui` `Input` + `Button`, `text-success-fg` / `text-destructive-text`, remove `primary-light`/`primary-navy`)
  - `apps/web/src/components/shared/consent-banner/ConsentBanner.tsx` (remove `primary-light`)
  - `apps/web/src/components/shared/header/Header.tsx` (semantic gradient + image variants, `interface`, `cn()`)
  - `apps/web/src/components/shared/bible-verse/BibleVerse.tsx` (semantic tokens, `cn()`)
  - `apps/web/src/components/shared/preview-banner/PreviewBanner.tsx` (semantic warning tokens preserving `z-[60]` on `role="region"`)
  - `apps/web/src/components/features/community-event/CommunityEvent.tsx` (semantic tokens, remove `bg-white`/`slate-*`/`gray-*`/`primary-light`)
  - `apps/web/src/components/features/info-connect/InfoConnect.tsx` (`bg-muted/50`)
  - `apps/web/src/components/features/contact-form/ContactForm.tsx` (`@idcr/ui` `<Notice>` replacing `green-*`/`red-*`)
  - `apps/web/src/components/features/component-cta/ComponentCta.tsx` (semantic light/dark CTA band + pill button)
  - `apps/web/src/components/features/our-mission-cta/OurMissionCta.tsx` (`text-primary-foreground` on `bg-primary/90` badge, document photo overlay)
  - `apps/web/src/components/features/our-mission-section/OurMissionSection.tsx` (card heading semantic alignment)
  - `apps/web/src/components/features/photo-grid/PhotoGrid.tsx` (`interface`, document photo overlay)
  - `apps/web/src/components/features/blog-section/BlogSection.tsx` (reuse `SectionHeader`)
  - `apps/web/src/components/features/blog-post-details/{AuthorInfo.tsx,FeaturedImage.tsx,RelatedArticles.tsx}` (semantic tokens)
  - `apps/web/src/components/features/sermon-details/{RelatedSermons.tsx,SermonByline.tsx,SermonInterpreter.tsx}` (semantic tokens)
- **Verification:**
  - `pnpm --filter @idcr/web test` passes 100% — including all new invariant assertions in `src/design-tokens.test.ts`.
  - `pnpm --filter @idcr/web type-check && pnpm --filter @idcr/web lint`.
- **Commit:** `feat(ICR-37): migrate apps/web surfaces and palette classes to semantic dark-mode tokens`

## 6. Browser-driven visual review & dark-mode surface tuning

- **Files touched:**
  - Any targeted visual polish adjustments discovered during live browser inspection across `apps/web/src/components/**` and `apps/web/src/app/**`.
- **Verification:**
  - Launch the app (local build/dev with content env when available, or verify every route rendered in a real headless Chromium browser at desktop `1440px` and mobile `375px`, both light and dark themes): `/`, `/who-is-jesus`, `/community`, `/come-meet-us`, `/blog`, `/blog/[slug]`, `/predicas`, `/predicas/[slug]`, and `/not-found`.
  - Visually inspect surface separation (`background` vs `card` vs `muted`), border subtlety, navbar overlay vs. scrolled solid logo legibility, WCAG AA contrast (`>=4.5:1` text, `>=3:1` graphical), warm/reverent dark-mode tone, mobile `>=44px` hit targets, and zero console/hydration errors; tune any rough edges before moving to docs/verification.
  - Re-run `pnpm --filter @idcr/web test && pnpm --filter @idcr/web type-check && pnpm --filter @idcr/web lint`.
- **Commit:** `fix(ICR-37): polish dark-mode contrast and surface hierarchy from browser review` _(skip commit if no visual adjustments were needed)_

## 7. Documentation, lessons, and Changesets (before the first gate)

- **Files touched:**
  - `docs/architecture/design-system.md` (update §3a, §4, §5, §6, and close the §7 `Divider` defect)
  - `docs/architecture/code-patterns-and-conventions.md` (update status notes for `Content.tsx`, `form.tsx`, `LoadingSpinner`, `Divider`, `Header`/`MainMenuDesktop`, `IconCard`/`SectionHeader`, and retired legacy UI/icon libs)
  - `CLAUDE.md` (update UI stack line `CLAUDE.md:147`)
  - `.changeset/icr-37-web-design-system-dark-mode.md` (`"@idcr/web": minor`)
  - Note: `tasks/lessons.md` is gitignored in this repo; any durable lesson discovered during implementation is recorded via the runner's `brief-add` flow rather than committed.
- **Verification:**
  - `pnpm format:check` on edited markdown/changeset files (or `pnpm prettier --check` on touched files).
  - Verify `docs/architecture/design-system.md`, `docs/architecture/code-patterns-and-conventions.md`, and `CLAUDE.md` match the landed `apps/web` implementation with zero stale references to removed files or libraries.
- **Commit:** `docs(ICR-37): update design system, conventions, CLAUDE.md, and add changeset`

## 8. Full local verification stack & E2E / browser visual QA readiness

- **Files touched:** none (verification checkpoint; fixup commit only if a gate surfaces an issue).
- **Verification:**
  - Run the complete workspace verification stack from repo root:
    - `pnpm type-check`
    - `pnpm lint`
    - `pnpm test:local`
    - `pnpm build:local`
  - Confirm `git status` is clean inside the worktree and main checkout.
  - Acceptance / E2E browser QA (AC 4) runs in the acceptance stage against live Vercel `preview` (and post-merge `staging`) capturing light + dark, desktop (`1440px`) + mobile (`375px`) screenshots across `/`, `/who-is-jesus`, `/community`, `/come-meet-us`, `/blog`, `/blog/[slug]`, `/predicas`, `/predicas/[slug]`, and `/not-found` (both `es-AR` and `en-US`, verifying theme toggle, navbar logo in scrolled & unscrolled states, WCAG AA contrast, zero console/hydration errors, and `>=44px` mobile touch targets; respecting `no-POST` live integration policy on contact/subscribe forms).
- **Commit:** _(no commit if clean; fixup commit only if verification uncovers an issue)_
