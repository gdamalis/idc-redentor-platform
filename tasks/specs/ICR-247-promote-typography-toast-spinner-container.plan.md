# ICR-247 plan: promote six web primitives into `@idcr/ui`

Follows [ICR-247-promote-typography-toast-spinner-container.md](./ICR-247-promote-typography-toast-spinner-container.md).
Every checkpoint runs in the `ICR-247` worktree on `feat/ICR-247-promote-typography-toast-spinner-container`.
Commit headers ≤ 100 chars. Never start a watch-mode test.

## 1. Red tests: invariants and the 11px token

- **Files:** `packages/ui/src/tokens.test.ts` (`text-2xs` = `0.6875rem`, no `text-2xs--line-height`),
  `packages/ui/src/design-tokens.test.ts`, `apps/web/src/design-tokens.test.ts`,
  `apps/admin/src/design-tokens.test.ts` (every new invariant in spec §2, including the arbitrary
  font-size regex), `packages/ui/src/index.test.ts` (new export check).
- **Verify:** `pnpm --filter @idcr/ui test`, `pnpm --filter @idcr/web test -- src/design-tokens.test.ts`,
  `pnpm --filter @idcr/admin test -- src/design-tokens.test.ts` each fail on the new assertions only
  (record the failing names as the red proof).
- **Commit:** `test(ICR-247): add red invariants for shared primitives and the 2xs type step`

## 2. Token: `--text-2xs` becomes 11px

- **Files:** `packages/ui/src/tokens.css` (value + comment; no line-height token).
- **Verify:** `pnpm --filter @idcr/ui test -- src/tokens.test.ts` green.
- **Commit:** `feat(ICR-247): set the 2xs type step to 11px`

## 3. Stateless primitives into `@idcr/ui`

- **Files:** `packages/ui/src/test-utils/tokens.ts` (new helper; `tokens.test.ts` imports its parser),
  `packages/ui/src/components/{typography,divider,container,section-header,spinner}/` (component,
  `index.ts`, test; Typography gains `display` + `small`; Spinner takes `label`),
  `packages/ui/src/index.ts`.
- **Verify:** `pnpm --filter @idcr/ui test` (new component tests green), `pnpm --filter @idcr/ui type-check`,
  `pnpm --filter @idcr/ui lint`.
- **Commit:** `feat(ICR-247): add Typography, Divider, Container, SectionHeader and Spinner to @idcr/ui`

## 4. Toast, Toaster and the toast store into `@idcr/ui`

- **Files:** `packages/ui/src/components/toast/{Toast.tsx,Toaster.tsx,use-toast.ts,index.ts,Toast.test.tsx,use-toast.test.ts}`,
  `packages/ui/src/index.ts`, `packages/ui/package.json` (`@radix-ui/react-toast ^1.2.7`),
  `pnpm-lock.yaml` (via `pnpm install`).
- **Verify:** `pnpm --filter @idcr/ui test` fully green, including `design-tokens.test.ts` except the
  `Sidebar`/`Avatar` font-size hits (fixed in 6); `pnpm --filter @idcr/ui type-check`.
- **Commit:** `feat(ICR-247): add Toast, Toaster and useToast to @idcr/ui`

## 5. Repoint `apps/web`, delete local copies, drop web deps

- **Files:** the ~40 importers listed by
  `grep -rlE "components/ui/(typography|toast|toaster|loading-spinner|container|divider|section-header)|hooks/use-toast" apps/web`
  (incl. `lib/content/rich-text/presets.tsx`, `app/[locale]/layout.tsx`, `ContactForm.tsx` and
  `SubscribeBanner.tsx` with `label={t("status.sr-loading")}`, `ShareButton.tsx`, `IconCard.tsx`);
  `ShareButton.test.tsx` and `layout.metadata.test.ts` partial `@idcr/ui` mocks; delete the seven
  `components/ui/*` folders and `src/hooks/use-toast.ts`; `apps/web/package.json` (remove
  `@radix-ui/react-toast`, `class-variance-authority`); `pnpm-lock.yaml`.
- **Verify:** the grep above returns nothing; `pnpm --filter @idcr/web test` green except the
  `ShareButton` font-size hit (fixed in 6); `pnpm --filter @idcr/web type-check && pnpm --filter @idcr/web lint`.
- **Commit:** `refactor(ICR-247): import shared primitives from @idcr/ui in apps/web`

## 6. Arbitrary font sizes become `text-2xs`

- **Files:** the nine `text-[11px]` sites and the `text-[10px]` badge (spec §2 list), plus
  `packages/ui/src/components/avatar/Avatar.test.tsx:62`.
- **Verify:** `grep -rnE "text-\[[0-9.]+(px|rem|em)\]" apps/web/src apps/web/lib apps/admin/src packages/ui/src`
  empty; `pnpm test` (all three packages) green.
- **Commit:** `fix(ICR-247): replace arbitrary 10px and 11px font sizes with the text-2xs step`

## 7. Documents and changeset (before the first gate)

- **Files:** `docs/architecture/design-system.md` (§4, new §4a type scale, §5, §6, §8),
  `docs/architecture/monorepo-packages.md`, `docs/architecture/code-patterns-and-conventions.md`,
  root `CLAUDE.md` primitive list, `.changeset/icr-247-promote-web-primitives-into-idcr-ui.md`
  (`"@idcr/ui": minor`, `"@idcr/web": minor`, `"@idcr/admin": patch`; one-sentence summary).
  Lessons file: nothing to record unless a correction arises during the run; then add it to
  `tasks/lessons.md`.
- **Verify:** `pnpm format:check`; `pnpm changeset status` lists the three bumps.
- **Commit:** `docs(ICR-247): document the shared primitives and the type scale`

## 8. Full verification

- **Verify:** `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local` all green
  (criterion 6). Diff review against the spec: every file in spec §2 touched, nothing else.
- **Commit:** none unless a fix is needed (`fix(ICR-247): …`).

## 9. End-to-end and visual QA (criterion 5)

Done by the tester. Production is never touched.

1. **Baseline, before merge (staging = current `main`).** On `https://staging.idcredentor.org`
   capture `/`, `/community`, one `/blog/<slug>` and one `/predicas/<slug>` (slugs recorded, present
   on staging and the preview), each in light and dark, at 1440px and 375px: 16 full-page
   screenshots. For every heading (`h1`–`h6`), `hr` divider and the subscribe-banner area, also
   record computed `font-family`, `font-size`, `line-height`, `font-weight`, `color`,
   `border-*-width/color`. Toast: on the blog and sermon pages open Share, click "copy link",
   screenshot the toast (light + dark, both widths) and record its computed styles. Spinner: in the
   subscribe banner, intercept the subscribe request with Playwright `page.route` and hold it (never
   continue it, so nothing reaches the server), submit, screenshot the pending spinner, then abort
   the route. Store all under `tasks/qa-evidence/ICR-247/baseline/`.
2. **Preview vs baseline (pre-merge).** Repeat step 1 on the PR's `idc-redentor-web` preview and
   compare: computed styles must match exactly; screenshots are compared per element (headings,
   dividers, toast, spinner), not full page, since content may differ. Any difference fails
   criterion 5. The copy-link toast appearing proves the shared toast store works across the
   package boundary. Optional: commit the steps as `apps/web/e2e/public/shared-primitives.spec.ts`
   (run with `BASE_URL=<preview> pnpm --filter @idcr/web e2e --project=e2ePublic`).
3. **Staging after merge.** Repeat step 1 on staging and compare against the baseline the same way.
   Because `packages` changed, post-merge QA also runs on `stagingAdmin`: open the media picker and
   the Sidebar group labels and confirm the 11px text renders (the badge is 1px larger, accepted).

- **Commit (only if the e2e spec is added):** `test(ICR-247): add preview check for shared primitives`
