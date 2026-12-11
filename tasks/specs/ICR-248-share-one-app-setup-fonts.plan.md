# ICR-248 plan: share one app setup (fonts, theme, base stylesheet)

Spec: `tasks/specs/ICR-248-share-one-app-setup-fonts.md`. Worktree
`.claude/worktrees/ICR-248`, branch `feat/ICR-248-share-one-app-setup-fonts`. Commit with
`git commit -F <file>` (the Bash guard refuses `$` and backticks in arguments). Each checkpoint
writes its failing tests first (TDD), then the code.

## 1. Fonts in `@idcr/ui` — prove `next/font` from a workspace package first

Files: `packages/ui/src/fonts.ts`, `packages/ui/src/fonts.test.ts`, `packages/ui/package.json`
(`./fonts` export; `next` peer + dev dependency), `pnpm-lock.yaml`, the five call sites
(`apps/web/src/app/{[locale]/layout.tsx,not-found.tsx,global-error.tsx}`,
`apps/admin/src/app/{[locale]/layout.tsx,not-found.tsx}`), both `layout.metadata.test.ts` (mock
`@idcr/ui/fonts`), the font parts of both `design-tokens.test.ts`.

Verify:

- Re-read the current nextjs.org `next/font` API page; note what it says about shared definition
  files and workspace packages (for the docs checkpoint).
- `pnpm install`; then `readlink -f` of `packages/ui/node_modules/next` equals
  `apps/web/node_modules/next` and `apps/admin/node_modules/next`. If not, fix the dependency ranges
  until it does (one `next` copy); do not continue on two copies.
- `pnpm --filter @idcr/ui test`, `pnpm --filter @idcr/web test`, `pnpm --filter @idcr/admin test`.
- `pnpm --filter @idcr/web build` and `pnpm --filter @idcr/admin build` succeed; the built CSS under
  `.next/static/` has `@font-face` rules for Outfit and Playfair Display and the `--font-outfit` /
  `--font-playfair` variable classes.
- `pnpm --filter @idcr/web start` (and admin on `PORT=3001`): computed `font-family` of `body`
  contains Outfit and of an `h1` contains Playfair Display, on a page and on the 404 page.
- If the build or the computed fonts fail, stop and return the question to the product judge
  (spec assumption 10).

Commit: `feat(ICR-248): define the Outfit and Playfair fonts once in @idcr/ui`

## 2. Shared `ThemeProvider` and `ThemeToggle`

Files: `packages/ui/src/theme/{ThemeProvider.tsx,ThemeToggle.tsx,index.ts}` + their tests,
`packages/ui/package.json` (`./theme` export; `next-themes` peer + dev dependency),
`pnpm-lock.yaml`, `packages/ui/src/design-tokens.test.ts`, the five call sites (provider),
`apps/web/src/components/shared/navbar/Navbar.tsx` + `Navbar.test.tsx`,
`apps/admin/src/components/shell/topbar.tsx` + `topbar.test.tsx`, web `layout.metadata.test.ts`
(mock `@idcr/ui/theme`), theme parts of both `design-tokens.test.ts`. Delete
`apps/web/src/components/shared/theme-toggle/` and `apps/admin/src/components/theme/`.

Verify:

- `readlink -f` of `packages/ui/node_modules/next-themes` equals both apps' copy.
- The new tests fail before the code (missing modules; topbar asserts against the stub) and pass
  after; `Navbar.test.tsx` passes in both locales.
- `grep -rn "next-themes\|theme-toggle\|components/theme" apps/*/src --include=*.ts --include=*.tsx`
  shows only test mocks.
- `pnpm --filter @idcr/ui lint type-check`, same for web and admin.

Commit: `feat(ICR-248): share one ThemeProvider and ThemeToggle from @idcr/ui`

## 3. Shared base stylesheet

Files: `packages/ui/src/base.css`, `packages/ui/package.json` (`./base.css` export),
`apps/{web,admin}/src/app/globals.css`, base-CSS parts of the three `design-tokens.test.ts`.

Verify:

- Tests fail on the old `globals.css` and pass after; the two `globals.css` stay byte-identical
  (`diff`).
- Both builds succeed; the built CSS still contains the `*` border rule, the `body` rule
  (font-sans, antialiased, background, foreground) and the `h1`–`h6` serif rule. Compare the size and
  these rules against a build of `main` (no lost rules).

Commit: `refactor(ICR-248): move the shared base layer into @idcr/ui/base.css`

## 4. Drop unused `clsx` and `tailwind-merge` from both apps

Files: `apps/web/package.json`, `apps/admin/package.json`, `pnpm-lock.yaml`, retired-dependency
assertions in both apps' `design-tokens.test.ts`.

Verify: `grep -rn "clsx\|tailwind-merge" apps/*/src apps/*/lib` is empty; `pnpm install
--frozen-lockfile` passes after the regenerated lockfile; app tests green.

Commit: `chore(ICR-248): remove unused clsx and tailwind-merge from both apps`

## 5. End-to-end specs

Files: `apps/web/e2e/public/theme-and-fonts.spec.ts` (`e2ePublic`),
`apps/admin/e2e/admin/theme-and-fonts.smoke.spec.ts` (`e2eAdmin`), as specified in the spec.

Verify: run each against the local production servers from checkpoint 1
(`BASE_URL=http://localhost:3000 pnpm --filter @idcr/web e2e --project=e2ePublic
theme-and-fonts`, admin on 3001 with `--project=e2eAdmin`); both green, light and dark.

Commit: `test(ICR-248): e2e check of fonts, no-flash theme and toggle on both apps`

## 6. Documents, changeset, lessons

Files: `docs/architecture/design-system.md` (§2, §4), `docs/architecture/monorepo-packages.md`
(§1, §7, §8, plus the `next/font` docs-check result and the one-copy `readlink` rule),
`docs/architecture/code-patterns-and-conventions.md` (§3.1, §5.3), `CLAUDE.md` (line 13),
`.changeset/icr-248-share-app-setup.md` (`"@idcr/ui": minor`). Lessons (`tasks/lessons.md`): add an
entry only if checkpoints 1–5 needed a workaround; otherwise none.

Verify: `pnpm format:check`; `pnpm changeset status` lists `@idcr/ui` minor and the app cascade.

Commit: `docs(ICR-248): document the shared app setup in @idcr/ui`

## 7. Full gates and local browser check

Run `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local` (all green). Then drive
both local production servers in a real browser: light and dark, desktop and a 390px mobile
viewport with touch emulation; web toggle in the navbar over the hero (see-through colours) and
scrolled (solid), web mobile-menu toggle, admin topbar toggle (signed in); reload with dark stored
and with system dark: no flash; console free of hydration warnings. No commit.

## 8. Rebase after ICR-247 merges

Wait for ICR-247 to merge (owner answer), rebase on `main`, resolve the expected conflicts (spec
assumption 11), regenerate `pnpm-lock.yaml` with `pnpm install`, rerun checkpoint 7's gates. Then
pre-merge QA for criterion 5 on `preview` and `previewAdmin` with staging as the font baseline;
staging checked again after merge.
