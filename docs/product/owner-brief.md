# Owner brief

The owner's standing answers, the rulings agents made on the owner's behalf, and lessons from
autonomous runs. Every agent role reads this file before it starts. Entries are dated and kept
short. New entries are collected in the run's pending brief and moved here in one docs pull
request at the end of a run.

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

## Lessons

- 2026-12-09 ICR-240: Before claiming a design token has zero consumers, grep for the Tailwind
  utility (for example `text-3xl`), not only the CSS variable (`--font-size-3xl`);
  `design-system.md` §7 got this wrong.
- 2026-12-10 ICR-241: Declare `"sideEffects": ["./src/tokens.css"]` in `packages/ui/package.json`
  plus `experimental.optimizePackageImports: ["@idcr/ui"]` in both Next apps, so unused Radix
  overlays do not bloat `apps/web`'s root client bundle. Mark Node `fs` tests under jsdom Vitest
  with `// @vitest-environment node` so `import.meta.url` stays `file://`.

**Last reviewed:** 2026-12-10
