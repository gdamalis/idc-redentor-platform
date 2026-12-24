# Description

<!-- What does this PR do and why? Link the Linear issue: [ICR-N](https://linear.app/divinelab/issue/ICR-N) -->

Ticket: [ICR-N](https://linear.app/divinelab/issue/ICR-N)
Type: <!-- feat | fix | perf | docs | chore | refactor -->

# Changes

<!-- Bullet the main changes (new/modified files, behavior) -->

-

## Test plan

- [ ] `pnpm type-check`
- [ ] `pnpm lint`
- [ ] `pnpm verify:design-system` / `pnpm test:local`
- [ ] `pnpm build:local` (when changing UI, tokens, or build config)
- [ ] Manual smoke on the Vercel preview deployment

## Design system

- [ ] Uses `@idcr/ui` primitives and semantic tokens first; any missing reusable primitive was added to `packages/ui` with a Changeset and `/design-system` catalog entry (no local duplicates)
- [ ] App-local components are domain/feature compositions only (`docs/architecture/design-system.md` §4)
- [ ] Non-CSS surfaces (emails, PDFs, manifests, `themeColor`, offline HTML, featured cards) derive colors/fonts from `BRAND_COLORS` / `BRAND_DARK_COLORS` / `BRAND_FONTS` / `hexToRgba`
- [ ] Any media-overlay or brand-mark color exception carries an inline `ds-allow: <category> — <reason>` comment (N/A if no UI/visual change)

## i18n

- [ ] Any new user-facing copy added to **both** `public/locales/es-AR.json` and `public/locales/en-US.json` (N/A if none)

## Risk & rollback

<!-- Anything risky (email/forms, likes/Mongo, CSP, secrets)? Rollback = revert this PR. -->
