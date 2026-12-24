# ICR-30 — Plan

Spec: [`ICR-30-dx-clean-up-dead-code.md`](./ICR-30-dx-clean-up-dead-code.md).
All work happens in the worktree `.claude/worktrees/ICR-30`.

## Checkpoint 1 — Baseline bundle stats, delete dead files, remove unused form dependencies (AC 1 & AC 2)

- **Files touched:**
  - Delete `apps/web/src/utils/classNames.ts`
  - Delete `apps/web/src/components/features/blog-post-details/KeywordTags.tsx`
  - Edit `apps/web/src/components/features/blog-post-details/index.ts` (remove `export { KeywordTags } from './KeywordTags';`)
  - Delete `apps/web/src/constants.ts`
  - Edit `apps/web/package.json` (remove `@hookform/resolvers` and `react-hook-form`)
  - Regenerate `pnpm-lock.yaml` via `pnpm install`
- **Steps:**
  1. Capture the pre-change client-bundle baseline before editing code (scratch file in `/tmp`,
     deleted in Checkpoint 2):
     `pnpm --filter @idcr/web build && pnpm --filter @idcr/web bundle:stats --json /tmp/icr-30-bundle-before.json`
  2. Delete the three dead files and remove the `KeywordTags` re-export from
     `apps/web/src/components/features/blog-post-details/index.ts`. Do **not** touch
     `apps/web/public/locales/*.json` or `apps/web/src/i18n/blog-post-actions-i18n.test.ts`.
  3. Remove `@hookform/resolvers` and `react-hook-form` from `apps/web/package.json` and run
     `pnpm install` at the worktree root to update `pnpm-lock.yaml` cleanly.
- **Verification:**
  - `git grep -n "classNames\|KeywordTags\|revalidateDuration\|react-hook-form\|@hookform/resolvers" -- apps/ packages/`
    confirms zero remaining code imports/references to the deleted files or removed packages.
  - `pnpm --filter @idcr/web exec vitest run src/i18n/blog-post-actions-i18n.test.ts` passes.
  - `pnpm type-check` and `pnpm lint` pass.
- **Commit:** `fix(ICR-30): remove dead code and unused react-hook-form dependencies`

## Checkpoint 2 — Deduplicate `apps/web` locale lists from `@idcr/content` & verify client bundle (AC 3)

- **Files touched:**
  - Edit `apps/web/src/i18n/config.test.ts`
  - Add `apps/web/src/i18n/routing.test.ts`
  - Edit `apps/web/src/service/broadcast/types.test.ts`
  - Edit `apps/web/src/i18n/routing.ts`
  - Edit `apps/web/src/i18n/config.ts`
  - Edit `apps/web/src/service/broadcast/types.ts`
  - Edit `apps/web/next.config.ts`
- **Steps:**
  1. **Red (TDD):** Add the reference-identity assertions in `config.test.ts`, new `routing.test.ts`
     (mocking `next-intl/navigation`'s `createNavigation`), and `broadcast/types.test.ts` asserting
     `toBe(LOCALES)` and `toBe(DEFAULT_LOCALE)` from `@idcr/content`. Run the three test files and
     confirm all three fail on the old code.
  2. **Green:** Update `apps/web/src/i18n/routing.ts`, `apps/web/src/i18n/config.ts`, and
     `apps/web/src/service/broadcast/types.ts` to import `DEFAULT_LOCALE`, `LOCALES`, and
     `type Locale` from `@idcr/content` while preserving all existing exports (`routing`, `i18n`,
     `Locale`, `BROADCAST_LOCALES`, `BroadcastLocale`, `DEFAULT_BROADCAST_LOCALE`).
  3. Add `"@idcr/content"` to `experimental.optimizePackageImports: ["@idcr/ui", "@idcr/content"]`
     in `apps/web/next.config.ts`.
  4. **Bundle check:** Run `pnpm --filter @idcr/web build` and
     `pnpm --filter @idcr/web bundle:stats --compare /tmp/icr-30-bundle-before.json`. Confirm zero
     client-bundle regression (specifically no Zod/schema bloat on `/[locale]/blog`,
     `/[locale]/predicas`, `/[locale]/who-is-jesus`, or `/[locale]`; gzip delta ~0 KB). Remove
     `/tmp/icr-30-bundle-before.json`.
- **Verification:**
  - `pnpm --filter @idcr/web exec vitest run src/i18n/config.test.ts src/i18n/routing.test.ts src/service/broadcast/types.test.ts`
    passes.
  - `bundle:stats --compare` shows ~0 KB gzip delta across every route.
  - `pnpm type-check` and `pnpm lint` pass.
- **Commit:** `fix(ICR-30): derive apps/web locale lists from @idcr/content`

## Checkpoint 3 — Documentation updates, changeset, and lesson (before first gate)

- **Files touched:**
  - `docs/architecture/i18n.md`
  - `docs/architecture/code-patterns-and-conventions.md`
  - `docs/architecture/monorepo-packages.md`
  - `docs/architecture/forms-and-email.md`
  - `CLAUDE.md`
  - `.changeset/icr-30-dx-clean-up-dead-code.md` (`"@idcr/web": patch`)
  - `<mainRepoRoot>/tasks/lessons.md` (gitignored, local only — add a lesson if one emerged, or note
    nothing learned; never committed)
- **Steps:**
  1. Update the five documentation files listed in the spec's `## Documents to update`.
  2. Create `.changeset/icr-30-dx-clean-up-dead-code.md` with `"@idcr/web": patch` and a concise
     `ICR-30: ...` summary.
  3. Record any lesson (or nothing learned) in `<mainRepoRoot>/tasks/lessons.md`.
- **Verification:**
  - `pnpm format:check` clean on edited docs/markdown.
  - `pnpm lint` passes.
- **Commit:** `docs(ICR-30): update architecture docs and add web patch changeset`

## Checkpoint 4 — Full local verification stack (AC 4)

- **Files touched:** none (unless a check reveals an issue to fix).
- **Steps:** Run the full local verification stack from the worktree root:
  - `pnpm type-check`
  - `pnpm lint`
  - `pnpm test:local`
  - `pnpm build:local`
- **Verification:** All four commands exit 0; `git status` clean.
- **Commit:** none (fix-ups only if required).

## Checkpoint 5 — End-to-end acceptance QA (post-merge on staging)

- **Files touched:** none.
- **Steps:** Per `yoke.config.json` (`standard` tier, `qa.apps` → `web`), post-merge QA verifies on
  `https://staging.idcredentor.org`:
  - `/` redirects to `/es-AR`; both `/es-AR` and `/en-US` load cleanly with zero console errors.
  - `LanguageSwitcher` switches between `ES` and `EN` across pages, and `<link rel="alternate" hreflang="...">`
    tags remain intact for `es-AR` and `en-US`.
  - A published blog post detail page renders cleanly with working `PostActions` (`LikeButton` /
    `ShareButton`) and zero console/hydration errors.
- **Verification:** Acceptance QA passes with zero regressions.
- **Commit:** none.
