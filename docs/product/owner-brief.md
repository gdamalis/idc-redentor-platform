# Owner brief

The owner's standing answers and the rulings agents made on the owner's behalf (operational
lessons from autonomous runs live in `tasks/lessons.md`, per canon rule 15). Every agent role reads
this file before it starts. Entries are dated and kept short. New entries are collected in the
run's pending brief and moved here in one docs pull request at the end of a run.

## Standing answers

- 2026-12-09 ICR-99: **Re-scoped to blog/sermon detail pages with component tests even if #418 no
  longer reproduces.** After `ICR-103`, even if React #418 no longer reproduces live, ship a small
  PR adding `ShareButton` hydration and native-share vs. desktop dialog component tests.
- 2026-12-09 ICR-22: **Web app manifest `start_url` and icon palette.** Use `start_url: "/"` and
  light-background branded icons (`#f9fafb` / `#0059b3` from `@idcr/ui/tokens.css`), reusing the
  icon set and manifest/layout test pattern landed in `apps/admin` by `ICR-125`/`ICR-126`.
- 2026-12-09 ICR-41: **Re-scoped to remaining JSON-LD gaps.** Focus on `Event` ISO-8601 `startDate`
  with `-03:00` offset, `<JsonLd />` XSS escaping on blog/sermons, `BreadcrumbList` on nested pages,
  localized publisher + `LOGO.default` consistency, and refreshing
  `docs/architecture/seo-and-metadata.md`.
- 2026-12-09 ICR-183: **Abandon `chore/design-sync` and close ticket.** Delete remote branch
  `origin/chore/design-sync` on GitHub (all `NOTES.md` findings are already captured in
  `design-system.md §7` and `ICR-240`/`ICR-37`), then close `ICR-183`.
- 2026-12-09 ICR-240: **`P-ICR-6` design system & dark mode scope (`ICR-240/241/242/37/243/244`).**
  `apps/web` ships full dark mode (`defaultTheme="system"`, toggle, browser visual QA); `@idcr/ui`
  uses pointer-aware hit targets (`>=44px` touch/mobile, `>=32px` floor / `36px` desktop) and
  exports shared brand hex/font tokens for emails and PDFs.
- 2026-12-10 ICR-27: **Take it end to end through merge.** Paths are under `apps/web/`; delete the
  unused `apps/web/config/plugins.js`; record baseline and after numbers on the PR and the ticket.
  The Performance project (`P-ICR-11`) closes after the merge.
- 2026-12-10 ICR-138: **Declining consent gates Vercel only; the map waits for consent.** Vercel
  Analytics and Speed Insights load only when `analytics-consent === "granted"`; GTM keeps loading
  under Consent Mode v2. Until consent is granted, the map is a placeholder card with a link out to
  Google Maps and no request reaches Google. Sentry and Google Signals are out of scope. The same
  PR updates `docs/product/privacy-policy.md` (both locales and its Maintenance triggers); the
  admin-panel republish is an "At release time" step. QA covers both locales: with consent declined
  there are no requests to `va.vercel-scripts.com`, `vitals.vercel-insights.com` or Google Maps.
- 2026-12-10 ICR-139: **Retention and erase-on-request for `website.contact` and `website.likes`.**
  Contact messages are kept 24 months, through a TTL index on `createdAt`. Likes keep every count
  and age out visitor IDs older than the visitor cookie's 1-year lifetime (the product judge picks
  the stand-in timestamp for legacy entries). Erase-on-request is a documented script, dry-run by
  default, covering both collections. Everything is proved on `website-staging` first; creating the
  production TTL index, migrating production likes and republishing the privacy policy are
  human-run "At release time" steps with guards, never run by an agent. The privacy policy's
  Maintenance triggers change in the same PR.
- 2026-12-11 ICR-247: **Type scale keeps every current `Typography` variant; arbitrary sizes fold
  into a new 11px `2xs` step; visual QA compares staging after merge against a pre-merge staging
  baseline.** Keep `h1`–`h6`, `body`, `body1`, `body2`, `caption`, `overline`, and `blockquote`
  with no website call-site or pixel change; document them as the scale and add `display`, `small`,
  and a new 11px `2xs` step (admin media-picker `text-[10px]` badge folds into `2xs`). Visual QA
  captures staging screenshots of `/`, `/community`, `/blog/[slug]`, and `/predicas/[slug]` (light
  and dark, 1440px and 375px) before merge and compares staging after merge against them. `Spinner`
  takes its screen-reader text as a prop (keeping `@idcr/ui` free of `next-intl`); `IconCard`
  stays app-local because it depends on website motion components.
- 2026-12-11 ICR-248: **Start in parallel with `ICR-247`; shared `ThemeToggle` keeps each app's
  current look; browser QA runs on both previews before merge.** Rebase on `main` and merge only
  after `ICR-247` merges. Shared `ThemeToggle` keeps each app's current look via variants (website
  ghost icon with hero see-through style via `className`, website mobile-menu labeled button, admin
  outline icon), plus a 44px hit target on coarse pointers and no other visible change. Browser QA
  runs on both web and admin previews pre-merge (light + dark, desktop + mobile, staging as font
  baseline) and checks staging again after merge.
- 2026-12-11 ICR-249: **Shadows `card`/`raised`/`overlay` at existing `shadow-sm`/`md`/`lg` values;
  every `z-*` uses a named layer; reduced-motion rules; AC4 live stacking probe fallback.**
  Shadows use three named levels `card`/`raised`/`overlay` at existing `shadow-sm`/`md`/`lg` values
  (`xl` folds into `overlay`, dark mode unchanged). Every `z-*` utility uses a named layer,
  including in-component `base`/`raised`. `Spinner` keeps turning under reduced motion (essential
  motion); website entrance animations render their final state at once with no opacity fade under
  reduced motion. AC4 on staging admin triggers a toast through a non-writing action if available,
  else proves stacking with a live probe (computed `z-index` + `elementFromPoint`, following
  `ICR-240`). Motion wrapper stays in `apps/web`; inline durations/easings map to nearest tokens;
  new tokens mirror into `tasks/specs/design-system/styles.css`.
- 2026-12-11 ICR-250: **Heavy QA on admin preview before merge; mutation feedback becomes toasts;
  `loading.tsx` skeletons and standalone Radix `Tooltip`.** QA depth is heavy on the admin preview
  before merge (light + dark, desktop + 375px, standing staging QA account). Confirmations and
  failures after save, delete, invite, or role change become toasts (`ToastProvider` mounted in
  admin layout); fix-before-resubmit errors (error summary, field errors, login error) stay inline
  as `Notice`. Add `loading.tsx` skeletons for dashboard, users, roles, every content list (posts,
  sermons, authors, topics, verses, media), and content editors (sermon editor included); none on
  auth or not-found pages. Use `Pagination`/`SegmentedToggle` only where already hand-rolled. Build
  standalone `Tooltip` on the Radix primitive used by `SidebarTooltipItem`, applied to icon-only
  admin buttons (editor toolbar, row actions) only. Brand-mark exception covers logo artwork only
  (recorded in `design-system.md`); admin not-found `text-white` becomes `text-primary-foreground`
  via `Button`.
- 2026-12-12 ICR-251: **Design-system catalog lives in `apps/web` (404 on production); baselines
  run in the pinned Playwright Docker image; static HTML mock-ups stay historical.** Catalog lives
  in `apps/web` and returns 404 when `VERCEL_ENV` is `production`; screenshot baselines are
  generated and compared inside the official Playwright Docker image (one documented local command,
  same image in CI); the 14 static HTML mock-ups stay in place, marked historical by a README note.
  Screenshot and axe tests run against a local build in CI with no sign-in or secrets.
- 2026-12-24 ICR-244: **Local-only CI everywhere (`ICR-262` landed).** All
  `.github/workflows/*.yml` files are manual `workflow_dispatch`-only; validate every ticket via
  `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local`
  (`docs/architecture/local-checks.md`) and never add automatic `pull_request` / `push` triggers to
  `.github/workflows/*.yml`.

## Rulings made on the owner's behalf

- 2026-12-08 ICR-170: **Thrown send errors keep their current full log** (picked between two
  readings). When the email provider call throws (for example a network failure), the website
  keeps logging the full error, as it did before. Only the provider's error answer is narrowed to
  its name and message. Criterion 3 says "as today", a network error carries neither the
  recipient nor the message, and the full error keeps the stack and cause needed to debug it.
  Cites the ticket's criterion 3 and `apps/web/src/service/mailing/resend.adapter.ts`.
- 2026-12-09 ICR-99: **Tests-only change is declared behaviour-preserving for the red-proof gate.**
  Red proof failed because the new `ShareButton` tests pass on the old code, which is expected:
  neither the 16-load staging matrix nor the hydration tests found a mismatch, so no production
  code changed. The spec meant to declare this under `## Behaviour preserved`, but the red-proof
  gate requires the heading `## Preserves behaviour`, and `tasks/specs` counts as runtime paths in
  this project's risk config. The spec writer renamed the heading and stated the declaration
  unconditionally (checkpoint 3 skipped), the product judge re-judged the spec, and test teeth were
  verified via mutation proof (M1–M4). Cites `ICR-99` standing answer and
  `tasks/specs/ICR-99-fix-react-418-hydration-mismatch.md`.
- 2026-12-09 ICR-26: **Non-prod AC 5 GTM/GA4 check uses preserved CSP directives and zero `gtm.js`
  violations when `NEXT_PUBLIC_GTM_ID` is unset** (picked between two readings).
  `NEXT_PUBLIC_GTM_ID` is unset in both Preview and Staging, and production is hard-denied to QA
  (`yoke.config.json`). `ICR-26` frames AC 5 as CSP non-regression rather than provisioning
  non-prod GTM: live Preview headers preserve `script-src`, `connect-src`, and `img-src` verbatim;
  none of the 7 newly added directives restrict GTM/GA4 (`@next/third-parties` renders `<script>`
  only, `ad_storage` permanently denied); and all active non-prod integrations passed live across
  all 5 routes in both locales. Live GTM/GA4 container firing is verified during the owner's
  production release smoke-check on `www.idcredentor.org`. Cites `ICR-26` AC 5, `yoke.config.json`,
  `docs/architecture/gtm-ga4-setup.md`, `apps/web/src/app/[locale]/layout.tsx`, and
  `apps/web/config/securityHeaders.js`.
- 2026-12-09 ICR-240: **Dead v3 type tokens keep Tailwind's default sizes (no pixel change)**
  (picked between two readings). `--font-size-3xl`/`--font-size-4xl` are renamed to the Tailwind v4
  names `--text-3xl`/`--text-4xl` at the Tailwind defaults (1.875rem / 2.25rem), so no heading on
  either app changes size. The design values from `foundations.html` (1.75rem / 2.5rem) are
  recorded as a deviation in `design-system.md` §8, and the wrong "zero consumers" claim in §7 is
  corrected. Cites `design-system.md` §7, `ICR-240` criterion 5 ("no visual regressions") and
  `packages/ui/src/tokens.css`.
- 2026-12-09 ICR-240: **AC 5 legibility on `previewAdmin` may use a live class-render probe only for
  states unreachable without a POST** (picked between two readings). States reachable with no
  network request are shown in place (link-dialog field error, media-upload notice error, and the
  "changed"/`MissingEnChip` chips where staging data shows them). Only states shown to be
  unreachable under the `previewAdmin` no-POST policy (always Notice success) may be proved by
  rendering the component's exact classes on the live page and measuring contrast ≥ 4.5:1, each
  listed with its reason and backed by `primitives.test.tsx` and `tokens.test.ts`. Cites `ICR-240`
  criterion 5 and `yoke.config.json` `qa.env.previewAdmin`.
- 2026-12-10 ICR-27: **The bundle report uses Next's built-in Turbopack analyzer, not
  `@next/bundle-analyzer`** (picked between two readings). `ANALYZE=true pnpm build` turns on
  `next build --experimental-analyze` through the `apps/web` build script, with `ANALYZE` in
  `turbo.json`'s build env; no new dependency and `next.config.ts` unchanged. Production builds with
  Turbopack, so the webpack-only plugin would measure a bundle production never ships. The flag is
  experimental (noted in `docs/architecture/bundle-size.md`). Cites `ICR-27` criterion 1,
  `apps/web/package.json` and `apps/web/vercel.json`.
- 2026-12-10 ICR-138: **AC 5 is met by the canonical policy copy; the live republish is a
  release-time step** (picked between two readings). "The published privacy policy matches the
  shipped behaviour" is met when `docs/product/privacy-policy.md`, which names itself the source of
  truth, matches the shipped behaviour in both locales and its Maintenance triggers are updated.
  Republishing the live page from the admin panel is a human step in the release note, done after
  the production deploy, and does not gate acceptance or Done: the republish must follow the
  deploy, and the deploy ships only Done tickets, so the other reading could never close. Cites the
  `ICR-138` standing answer, `privacy-policy.md` lines 3–8, yoke charter §2 and the `ICR-26` ruling.
- 2026-12-10 ICR-139: **Existing likes get the post's last-updated time as their timestamp** (picked
  between two readings). The one-time backfill gives each untimestamped visitor entry the post's
  `updatedAt` (the time of the last like or unlike on that post), or the migration time when
  `updatedAt` is missing. `updatedAt` is set in the same write as every like and unlike, and the
  visitor cookie is created with the first like and never renewed, so a pruned ID's cookie has
  always expired already. Chosen over "migration date for every entry" because it keeps less stale
  data, per the boundary to minimise the PII surface; cheap to switch before the production
  backfill runs. Cites `docs/product/scope-and-boundaries.md`, `apps/web/src/service/like.service.ts`
  and `apps/web/src/app/api/likes/route.ts`.
- 2026-12-11 ICR-250: **AC3 empty lists are proven live with a no-match search; content toasts by
  source and tests** (picked between two readings). Re-run acceptance QA loads
  `/es-AR/content/{sermons,posts,verses,authors,media}?q=zzqa250nomatch` on the admin preview
  (light/dark, desktop/375) and confirms `[data-slot=empty-state]` with the no-matches text and
  Clear filters link; these are plain page loads with no writes. Content save/publish/delete toasts
  rest on the entry editor's toast calls and unit tests: blocking the save request throws without a
  toast and a draft save on a new entry writes a real document, which report mode forbids. The
  shared `Toast` is already proven live (sign-out error, role created/deleted). Users and roles
  tables can never be empty on the preview. Cites owner brief `ICR-250` and `ICR-249` standing
  answers, `apps/admin/src/components/content/content-list-view.tsx`, and
  `apps/admin/src/components/content/entry-editor.tsx`.
- 2026-12-12 ICR-257: **Land `5700cc6` by cherry-pick under the `ICR-257` key; `@idcr/web` patch
  changeset; AC3 load test is a documented command, not a committed script.** Cherry-pick
  `-x 5700cc6` and amend the header to
  `fix(ICR-257): run each design-system overlay state as its own test`. Add a `@idcr/web` patch
  changeset (`fix` → `patch`). AC3 is proven with 64 `yes > /dev/null` loops plus
  `pnpm design-system:check --workers=16 --repeat-each=6` (pass = exit 0 and 6× the `--list`
  total), documented in the spec rather than committed, because scope is landing the fix. AC1 is
  proven pre-merge in the worktree and again post-merge on `main`. Cites `ICR-257` Original request
  (Suggested approach and Scope) and `docs/architecture/versioning.md`.
- 2026-12-12 ICR-257: **Avatar screenshot wait added to fix a load flake that blocked AC3.** The
  first AC3 load run failed 6 of 1368, all avatar section screenshots (Radix Avatar mounts its
  `img` after an off-screen load, so the screenshot caught the IR fallback). Commit `7dd38ea` waits
  for the 3 avatar images before that screenshot; no timeout, retry, or baseline changed. Fixing a
  flaky test that blocks this ticket's own check is not widening scope. The second load run passed
  1368/1368. Cites `ICR-257` AC3 and Scope and yoke charter floor (fixing what blocks this ticket's
  own checks).
- 2026-12-24 ICR-182: **Keep server-side `deleteUser` + `createUser` for unverified unlinked
  Firebase orphans with Mongo UID fence and post-fence `getUser` check** (picked between two
  readings). Reading A is required; Reading B (refusing automatic `deleteUser` and failing closed)
  would drop AC 3 and contradict `ICR-182` Original request and `docs/architecture/admin-auth.md`
  (which explicitly deferred deliberate server-side delete-and-recreate of unverified pre-existing
  Firebase accounts from `ICR-127` to `ICR-182` so an attacker-controlled unverified credential
  cannot block or inherit an admin invite). `firebase-admin/auth`'s
  `BaseAuth.deleteUser(uid: string): Promise<void>` offers no conditional/CAS parameter, so atomic
  Firebase deletion is impossible on this SDK. Hardening the delete path with (1) the serializable
  MongoDB per-email UID fence (`invite_provision_fences` synchronized with `resolveOrProvision`
  inside `withAdminTransaction`, keeping all Firebase calls outside Mongo transactions per AC 4) so
  no `AdminUser` can ever bind to a fenced UID, and (2) a fresh post-fence `auth.getUser(uid)`
  check immediately before `auth.deleteUser(uid)` (aborting deletion and unfencing `uid` if the
  account became `emailVerified: true` or its normalized email changed during the Mongo
  transaction) narrows the exposure to the irreducible sub-millisecond RPC gap between
  `getUser(uid)` and `deleteUser(uid)`. That residual platform boundary is acceptable because
  `apps/admin` is an invite-only internal app on a dedicated Firebase project (`idcr-admin` /
  `idcr-admin-staging`) with zero self-service email-change UI and stores all user/role/application
  data exclusively in MongoDB (`AdminUser`), never Firebase. Cites `ICR-182` Original request and
  AC 3, `docs/architecture/admin-auth.md`, `tasks/specs/admin-platform-brief.md`,
  `firebase-admin/lib/auth/base-auth.d.ts`, `apps/admin/src/lib/auth/invite-firebase.ts`,
  `apps/admin/src/lib/auth/provision.ts`, and
  `apps/admin/src/service/invite-provision-fence.service.ts`.
- 2026-12-24 ICR-30: **Add `"sideEffects": false` to `packages/content/package.json` to prevent
  +34.4 KB client bundle Zod leak.** Empirical `pnpm --filter @idcr/web bundle:stats --compare`
  showed `experimental.optimizePackageImports: ["@idcr/ui", "@idcr/content"]` alone still leaked
  +34.4 KB gzip of Zod schemas into 6 client routes when `apps/web/src/i18n/{routing,config}.ts`
  imported `LOCALES`/`DEFAULT_LOCALE` from `@idcr/content`. Adding `"sideEffects": false` to
  `packages/content/package.json` (matching `@idcr/ui`'s `ICR-241` pattern, verified zero side
  effects in `packages/content/src/` and 130/130 tests green) eliminated all Zod from `apps/web`
  client chunks and reduced 3 routes by 34.4 KB gzip. `.changeset/icr-30-dx-clean-up-dead-code.md`
  includes `@idcr/content: patch` alongside `@idcr/web: patch`, and QA covers both `web` and
  `admin`. Cites the `ICR-241` lesson, `tasks/specs/ICR-30-dx-clean-up-dead-code.md`,
  `packages/content/package.json`, and `apps/web/next.config.ts`.
- 2026-12-24 ICR-168: **Remove stale footer version display instead of rendering build SHA** (picked
  between two readings). Refinement selected Option 2 (cleanly remove the `package.json` version
  and trailing pipe separator from `apps/web/src/components/shared/footer/Footer.tsx`) over Option
  1 (rendering `VERCEL_GIT_COMMIT_SHA`). The public church site footer defines church logo, short
  description, social links, address, and navigation; internal package versions or raw commit SHAs
  are not visitor-facing requirements (`apps/admin` omits them too). Furthermore, production
  deploys run via `scripts/deploy-prod.sh` (`git archive HEAD` with `--meta githubCommitSha`),
  which does not auto-inject `VERCEL_GIT_COMMIT_SHA` without editing a sensitive deploy script, and
  `.github/workflows/release.yml` stays manual `workflow_dispatch`-only with `[skip ci]`. Package
  and deployed-build traceability are documented in `docs/architecture/versioning.md`. Cites
  `ICR-168` Original request, `docs/product/overview.md`, `docs/product/scope-and-boundaries.md`,
  `docs/architecture/versioning.md`, and `docs/architecture/deployments.md`.
- 2026-12-24 ICR-152: **Subscribe response contract lives in one shared type-only module, not
  route-local** (picked between two readings). The client service `apps/web/src/service/subscribe.ts`
  (imported by a `'use client'` component) must consume the same contract as the route. A type-only
  module next to the client service (`apps/web/src/service/subscribe.types.ts`) adds no runtime
  code to either bundle and follows the `service/broadcast/types.ts` precedent; it stays one
  declaration imported by both ends. Cites `ICR-152` Original request and
  `apps/web/src/service/broadcast/types.ts`.
- 2026-12-24 ICR-152: **`SubscribeResult` may stay as the form's UI-state type; only its body
  fields derive from the shared contract** (picked between two readings). "Consume the shared type
  rather than re-declaring `SubscribeResult`" is read as: no hand-written copy of the response
  body's fields. `SubscribeResult` (`success: boolean`, used by `SubscribeBanner.tsx`) is a
  different UI shape; deleting it would widen scope into the component. Its `messageKey` derives
  from the shared error type, and the runtime known-key fallback to `ERROR_UNEXPECTED` stays
  because the wire is untrusted, keeping zero runtime behaviour change. Cites `ICR-152` Original
  request (Scope bullet 3 and Out of scope "zero runtime behaviour change").
- 2026-12-24 ICR-152: **Risk hint raised to sensitive** (diff touches `apps/web/src/app/api/**`
  and `apps/web/src/service/**`). Both paths are listed in `risk.sensitivePaths`, so the ticket
  carries `Risk hint: sensitive` instead of the original light QA depth suggestion. This raises,
  never lowers, the tier; `tier.mjs` still classifies from the real diff. AC 2 was also restated
  naming message keys by constant because the original JSON examples were scrubbed to placeholders;
  no criterion was dropped. Cites `yoke.config.json` `risk.sensitivePaths` and `ICR-152` Original
  request AC 2.
- 2026-12-24 ICR-152: **Subscribe route passes per-branch member types to `NextResponse.json`, plus
  a union return annotation** (picked between two readings). Every `NextResponse.json` call uses
  `<SubscribeSuccessBody>` or `<SubscribeErrorBody>`, and `POST` is annotated
  `Promise<NextResponse<SubscribeResponseBody>>`. A `tsc` probe against `next@16.4.5` showed a
  union type argument accepts an object mixing both members' fields; the member type rejects it,
  and the return annotation catches any untyped sixth response. All declarations stay in one
  module, so AC1's single contract holds. Cites `ICR-152` Original request AC1 and
  `apps/web/node_modules/next/dist/server/web/spec-extension/response.d.ts`.
- 2026-12-24 ICR-152: **AC4 proven by a committed type-assertion file plus a run-notes red/revert**
  (picked between two readings). `apps/web/src/service/subscribe.types.test-d.ts` holds
  `@ts-expect-error` cases with descriptions (misspelled field, non-key string, extra field,
  `success: false`, untyped response) and positive controls; `tsc` checks it, Vitest does not
  collect it. Separately a `messagekey` typo in `route.ts` is shown red in run notes and reverted.
  Assertions are not placed in `route.ts` to avoid dead code in a production route. Cites `ICR-152`
  Original request AC4, `apps/web/tsconfig.json`, and `apps/web/vitest.config.ts`.
- 2026-12-24 ICR-152: **Add a characterisation unit test for the client `subscribe()`.** AC3
  requires the `ERROR_UNEXPECTED` fallback to keep working while the client narrowing code is
  rewritten; `SubscribeBanner.test.tsx` mocks `subscribe()`, so nothing covers the fallback. The
  new test pins about 10 input cases and passes on the old code; it adds no behaviour. Cites
  `ICR-152` Original request AC3 and
  `apps/web/src/components/shared/subscribe-banner/SubscribeBanner.test.tsx`.
- 2026-12-24 ICR-152: **No Playwright spec; end-to-end check is an API probe of the 400 paths
  only.** Bodies are fully pinned by `route.test.ts`. Probing 200/409 live would write to a Resend
  audience, so QA byte-compares only the invalid-body and non-JSON 400 responses. Cites
  `docs/architecture/forms-and-email.md` (Resend audiences) and `ICR-152` Original request AC2.
- 2026-12-24 ICR-152: **AC4 live red is `TS2561` (did-you-mean excess-property) for the
  `messagekey` typo.** The spec names the exact `messagekey` typo; `tsc` reports `TS2561`, the
  near-miss form of the `TS2353` excess-property check, so the red/revert kept that typo instead of
  picking a different misspelling. Plain `TS2353` is proven separately by the extra-field
  `@ts-expect-error` case in `subscribe.types.test-d.ts`. Run notes are kept in the staging dir
  because only yoke scripts write under `.yoke/runs`. Cites
  `tasks/specs/ICR-152-type-subscribe-response-body.md` section 1.4 and
  `apps/web/src/service/subscribe.types.test-d.ts`.
- 2026-12-25 ICR-268: **Cancel `ICR-268` (false-positive finding; zero findings hold)** (picked
  between two readings). Follow Reading A: make no code change and cancel `ICR-268` through the
  cancel gate (`product-judge --gate cancel`, then `product-manager` `mode: cancel`). Under
  TypeScript 5.9.3 with `apps/web/tsconfig.json` (`skipLibCheck: true`),
  `subscribe.types.test-d.ts` is not a declaration file (`ts.isDeclarationFileName === false`,
  `sourceFile.isDeclarationFile === false`), is included in `tsc --noEmit`, and loosening
  `subscribe.types.ts` triggers `TS2578` on all 5 `@ts-expect-error` directives (lines 54, 61, 69,
  76, 84) while removing line 54 triggers `TS2561`; `apps/web/vitest.config.ts` already excludes
  it. Rejected Reading B (renaming `.test-d.ts` or adding a meta-test/comment in a sensitive-tier
  chore PR) as widening scope for a non-existent defect and departing from standard `*.test-d.ts`
  naming; Reading A is also cheaper to reverse. Cites `ICR-268` Original request,
  `apps/web/src/service/subscribe.types.test-d.ts`, `apps/web/tsconfig.json`,
  `packages/config/tsconfig.base.json`, `apps/web/vitest.config.ts`, `yoke.config.json`
  (`risk.sensitivePaths`), `tasks/specs/ICR-152-type-subscribe-response-body.md`, and the `ICR-152`
  rulings.
- 2026-12-25 ICR-267: **Cancel `ICR-267` (false-positive finding; zero findings hold)** (picked
  between two readings). Follow Reading A: make no code change and cancel `ICR-267` through the
  cancel gate (`product-judge --gate cancel`, then `product-manager` `mode: cancel`). Under
  `@playwright/test@1.61.0` (`apps/web/package.json`), `_setupArtifacts`
  (`auto: 'all-hooks-included'`) hooks `runBeforeCreateBrowserContext` in
  `Browser._innerNewContext` to copy every absent key from `_combinedContextOptions` (including
  `baseURL` from `apps/web/playwright.config.ts`) into `browser.newContext(options)` inside
  `test()` blocks. All 6 tests in `apps/web/e2e/public/sermon-audio-seek-bar.spec.ts` run inside
  `test()` blocks and were independently verified live against a local HTTP server via `BASE_URL`,
  resolving `/es-AR/predicas` with zero invalid-URL errors. Rejected Reading B (defensive explicit
  `baseURL` / fixture rewrite) as unnecessary churn for a false-positive finding, matching the
  `ICR-268` precedent. Cites `ICR-267` Original request, the `2026-12-25 ICR-268` ruling,
  `apps/web/package.json`, `apps/web/playwright.config.ts`, and
  `apps/web/e2e/public/sermon-audio-seek-bar.spec.ts`.

**Last reviewed:** 2026-12-25
