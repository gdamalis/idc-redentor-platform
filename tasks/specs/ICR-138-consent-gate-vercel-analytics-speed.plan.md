# ICR-138 Implementation Plan

Spec: [`ICR-138-consent-gate-vercel-analytics-speed.md`](./ICR-138-consent-gate-vercel-analytics-speed.md)

> **Repo conventions:** functional-first, named exports, `interface` for props, `??` over `||`,
> kebab-case directories, `"use client"` only on the two gate components. The commit type is `chore`,
> so there is **no changeset** (`docs/architecture/versioning.md`). `tasks/lessons.md` is gitignored:
> never stage it. A lesson goes through the runner's `brief-add`. Write tests first: each red test
> below must fail before its production change.

## Checkpoint 1: Consent change notifier and shared hook (AC 4)

- **Files touched:**
  - `apps/web/src/lib/consent.ts`
  - `apps/web/src/lib/consent.test.ts` (new)
  - `apps/web/src/hooks/use-consent-preference.ts` (new)
  - `apps/web/src/components/shared/consent-banner/ConsentBanner.tsx`
  - `apps/web/src/components/shared/consent-banner/ConsentBanner.test.tsx` (new)
- **Work:**
  1. Write `consent.test.ts` (spec § Tests) and watch it fail (`subscribeConsent` missing).
  2. In `consent.ts`:
     - Export `ConsentValue`.
     - Add a listener `Set` and `subscribeConsent(listener)`. It registers the listener and a `storage`
       listener filtered to `key === "analytics-consent" || key === null`, and returns a cleanup that
       removes both.
     - Make `setConsentPreference` notify all listeners after the `try`/`catch`.
     - Leave `getConsentPreference`/`updateGtagConsent` untouched.
  3. Add `useConsentPreference()` as
     `useSyncExternalStore(subscribeConsent, getConsentPreference, () => "pending" as const)`.
  4. Write `ConsentBanner.test.tsx` against the current banner (it passes on old code: it guards the
     refactor), then switch the banner to `useConsentPreference()` and delete `emptySubscribe`. The
     test must still pass.
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/lib/consent.test.ts src/components/shared/consent-banner`
  - `pnpm type-check` · `pnpm lint`
- **Commit message:** `chore(ICR-138): add a change notifier and hook to the consent store`

## Checkpoint 2: Gate Vercel Analytics and Speed Insights on granted consent (AC 1, AC 3)

- **Files touched:**
  - `apps/web/src/components/shared/vercel-insights/ConsentGatedVercelInsights.tsx` (new)
  - `apps/web/src/components/shared/vercel-insights/index.ts` (new)
  - `apps/web/src/components/shared/vercel-insights/ConsentGatedVercelInsights.test.tsx` (new)
  - `apps/web/src/app/[locale]/layout.tsx`
- **Work:**
  1. Write the test file and watch it fail. It covers no choice, denied, granted, granted during the
     page view, server render closed, and the layout source guard. `vi.mock("@vercel/analytics/react")`
     and `vi.mock("@vercel/speed-insights/next")` render `data-testid` markers.
  2. Create the `"use client"` gate. It renders `<SpeedInsights /><Analytics />` only when
     `useConsentPreference() === "granted"`.
  3. In `layout.tsx`, remove both Vercel imports and replace `<SpeedInsights />` and `<Analytics />`
     with `<ConsentGatedVercelInsights />` in the same position. Touch nothing else: the
     consent-default script and GTM are unchanged.
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/components/shared/vercel-insights`
  - `pnpm type-check` · `pnpm lint`
- **Commit message:** `chore(ICR-138): load Vercel Analytics and Speed Insights only on granted consent`

## Checkpoint 3: Gate the Google Maps embed behind a placeholder card (AC 2, AC 3)

- **Files touched:**
  - `apps/web/src/components/features/community-event/ConsentGatedMap.tsx` (new)
  - `apps/web/src/components/features/community-event/CommunityEvent.tsx`
  - `apps/web/src/components/features/community-event/CommunityEvent.test.tsx`
  - `apps/web/public/locales/es-AR.json`
  - `apps/web/public/locales/en-US.json`
  - `apps/web/src/i18n/messages.test.ts`
- **Work:**
  1. Update `CommunityEvent.test.tsx` and `messages.test.ts` per spec § Tests and watch them fail
     (the old code renders the iframe in every state; `Connect.map-open-link` is missing).
  2. Add `Connect.map-open-link` with the value `"Ver en Google Maps"` to `es-AR.json` and
     `"Open in Google Maps"` to `en-US.json`.
  3. Create `ConsentGatedMap` (`"use client"`):
     - Granted: today's `<iframe>`, byte-for-byte the same attributes.
     - Otherwise: a placeholder `div` with the same height classes, holding a `MapPinIcon`, the
       address and an `<a target="_blank" rel="noopener noreferrer">` link. No image and no remote
       asset.
  4. In `CommunityEvent.tsx`:
     - Build `address` (`addressLine1` plus the location parts).
     - Build `mapsUrl`: `googleMapsUrl` when present, else
       `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`.
     - Render `<ConsentGatedMap … openLinkLabel={t("map-open-link")} />` inside the existing
       wrapper. The map side still depends on `mapEmbedUrl`.
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/components/features/community-event src/i18n`
  - `pnpm type-check` · `pnpm lint`
  - Check by eye in `pnpm dev`:
    - Clear `localStorage` and load `/es-AR/come-meet-us`. The placeholder shows with no layout jump
      in light and dark themes, and the Network tab shows no `google.com/maps` request.
    - Accept on the banner. The map appears with no reload.
- **Commit message:** `chore(ICR-138): show a map placeholder until analytics consent is granted`

## Checkpoint 4: Update the privacy policy and consent docs (AC 5)

- **Files touched:**
  - `docs/product/privacy-policy.md`
  - `docs/architecture/gtm-ga4-setup.md`
- **Work:**
  1. In `privacy-policy.md`, apply every edit in spec § Documents to update, in **both** locales:
     - §1, §3 (Vercel, Google, and the "any provider that delivers content" line), §4
       (`analytics-consent`), §5.
     - The effective dates and the `Last reviewed` footer.
     - The "Why this copy says what it says" rows L42 and L45, with current file:line references,
       plus a new row for the map gate.
     - The Maintenance triggers: narrow the old Vercel/Sentry trigger to Sentry, and add the
       consent-gate trigger and the GTM-on-decline trigger.
     - Keep the house style: plain language, no compliance claims, no hyperlinks in the copy.
     - Make the es-AR and en-US sections say the same thing.
  2. In `gtm-ga4-setup.md` §5:
     - §5.1: the consent choice also gates Vercel's tools and the map.
     - §5.3: the new files, the `subscribeConsent` notifier, the flow step 4, and the
       revoke-after-load note.
     - §5.5: the Network-tab check.
  3. Re-read the code from checkpoints 2–3 and confirm every line reference cited in the policy table
     is exact.
- **Verification steps:**
  - `pnpm format:check` (Prettier covers the markdown tables).
  - `grep -n "always on\|siempre" docs/product/privacy-policy.md` must leave no claim that Vercel or
    the map is ungated.
- **Commit message:** `docs(ICR-138): align privacy policy and consent docs with the consent gate`

## Checkpoint 5: Full local verification stack

- **Files touched:** none (fix anything that fails in the files above).
- **Verification steps:** `pnpm type-check` · `pnpm lint` · `pnpm test:local` · `pnpm build:local`
- **Commit message:** none, unless a fix is needed. In that case use
  `chore(ICR-138): fix <what> found by the verification stack`.

## Checkpoint 6: End-to-end consent gating spec on the PR preview (AC 1, AC 2, AC 3, both locales)

- **Files touched:** `apps/web/e2e/public/consent-gating.spec.ts` (new)
- **Work:** write the four cases in spec § Tests for `es-AR` and `en-US`: no choice, declined via
  banner, granted via banner without a reload, and returning granted.
  - Use the `VERCEL` and `MAPS` request patterns, which include the same-origin `/_vercel/insights/`
    and `/_vercel/speed-insights/` paths.
  - When there is no CMS map, skip the map assertions with a reason. The Vercel assertions always run.
  - Find the banner buttons by their locale text (`Está bien` / `Prefiero que no`, `That's fine` /
    `I'd rather not`).
- **Verification steps:**
  - `BASE_URL=<PR preview URL> pnpm --filter @idcr/web e2e --project=e2ePublic consent-gating`. The
    preview must pass the `qa.env.preview` gates, and is never production.
  - The red proof for cases 1 and 2: `BASE_URL=https://staging.idcredentor.org` (old code, before
    merge) sees `/_vercel/*` and `google.com/maps/embed` requests.
  - Acceptance QA (heavy, both locales) repeats the checks with Network-tab evidence and screenshots
    of the placeholder and of the granted map.
- **Commit message:** `test(ICR-138): add e2e coverage for consent-gated Vercel scripts and map`
