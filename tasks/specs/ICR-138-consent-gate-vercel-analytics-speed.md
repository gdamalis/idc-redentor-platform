# ICR-138: Consent-gate Vercel Analytics, Speed Insights and the Google Maps embed

- **Commit type:** `chore` · **Branch:** `chore/ICR-138-consent-gate-vercel-analytics-speed`
- **Risk tier:** standard · **QA depth:** heavy (ticket suggestion), both locales
- **Settled by the owner (2026-12-10, owner brief + ticket):** decline gates Vercel only (GTM keeps
  loading under Consent Mode v2); the map is a placeholder card with a plain link out to Google Maps
  until consent is granted, then the iframe renders as today; granted consent counts as the opt-in for
  AC 2; Sentry and Google Signals are out of scope; the same PR updates
  `docs/product/privacy-policy.md` (both locales + Maintenance triggers); the republish is an
  "At release time" step.

## Acceptance criteria reading

**Consent states.** `getConsentPreference()` in `apps/web/src/lib/consent.ts` returns `"granted"`,
`"denied"` or `null` (no choice, or storage unreadable). Only `"granted"` turns anything on. `null`,
`"denied"`, the server render and the first client render before hydration all count as **not
granted**. This is fail-closed: a browser whose `localStorage` throws never gets the Vercel scripts or
the map, and its banner still dismisses for the session as today.

1. **AC 1 — declined: no Vercel Analytics / Speed Insights requests, both locales.** `<Analytics />`
   and `<SpeedInsights />` are mounted only while the preference is `"granted"`. Verified by
   watching the network on `/es-AR` and `/en-US` pages. Note on hosts: the installed packages
   (`@vercel/analytics` 1.5.0, `@vercel/speed-insights` 1.2.0) load from **same-origin**
   `/_vercel/insights/*` and `/_vercel/speed-insights/*` on a Vercel deployment and only use
   `va.vercel-scripts.com` in development builds. A check on the two named hosts alone would pass
   without proving anything, so QA treats all four patterns as forbidden: `va.vercel-scripts.com`,
   `vitals.vercel-insights.com`, `/_vercel/insights/`, `/_vercel/speed-insights/`.
2. **AC 2 — declined or no choice yet: no Google Maps request on `/es-AR/come-meet-us` (and
   `/en-US/come-meet-us`) until the visitor opts in.** Granting consent on the banner is the opt-in
   (owner ruling). Until then the map slot shows a placeholder card: map-pin icon, the address, and a
   plain `<a>` to Google Maps (new tab). The card loads **no** Google asset (no static map image, no
   Google font or script). The server HTML never contains the iframe, in any consent state, so no
   request can leave before the client reads the preference. Forbidden patterns: any URL on
   `www.google.com/maps`, `maps.google.com`, `maps.googleapis.com`, `maps.gstatic.com`.
3. **AC 3 — granted: analytics, Speed Insights and the map work as today.** With `"granted"` (saved
   from an earlier visit, or chosen on the banner during this page view without a reload), the same
   `<Analytics />` (`@vercel/analytics/react`) and `<SpeedInsights />` (`@vercel/speed-insights/next`)
   mount with no props, and the iframe renders with today's exact attributes (`src={mapEmbedUrl}`,
   `className="h-[400px] w-full lg:h-[450px]"`, `style={{ border: 0 }}`, `allowFullScreen`,
   `loading="lazy"`, `title={t("map-title")}`, `referrerPolicy="no-referrer-when-downgrade"`) inside
   the same ring/rounded wrapper. GTM and Consent Mode v2 are untouched (`consentDefaultScript`,
   `<GoogleTagManager />`, `updateGtagConsent` unchanged). A returning visitor with `"granted"` sees the
   placeholder for one paint and then the map after hydration; that is the price of a server render
   that cannot read `localStorage`, and the placeholder keeps the same height so nothing shifts.
4. **AC 4 — one consent store.** `consent.ts` stays the only reader/writer of
   `localStorage['analytics-consent']`. It gains a change notifier (`subscribeConsent`) so components
   re-render when the choice changes in this tab (via `setConsentPreference`) or another tab (the
   `storage` event). A React hook (`useConsentPreference`) wraps `useSyncExternalStore` around that
   store and holds no state of its own. No context provider, cookie, or second key is added.
   `ConsentBanner` moves onto the same hook.
5. **AC 5 — the published policy matches shipped behaviour.** `docs/product/privacy-policy.md` (the
   canonical copy) is updated in this PR in **both** locales: §1 (automatic collection), §3 (Vercel and
   Google bullets plus the "any provider that delivers content" line), §4 (`analytics-consent` now
   also decides whether Vercel's tools and the map load), §5 (what declining stops and what it does
   not). The "Why this copy says what it says" table rows for §1 and decline get current line
   references, and the Maintenance triggers are updated. AC 5 is met by this canonical copy
   matching the shipped behaviour (ruling of 2026-12-10, `docs/product/owner-brief.md`). The live
   page matches once a human republishes it from the admin panel after the release deploy (see
   Production steps); that republish is a release-time step and does not gate acceptance or Done.

### Out of scope

- Blocking GTM on decline, Sentry gating, Google Signals, GA4 console changes (owner ruling).
- A preferences UI for changing a past choice, and any change to the banner copy (the banner says
  "analytics", and the owner ruled that granted consent is the map opt-in; the policy discloses that).
- CSP changes: `apps/web/config/securityHeaders.js` already has `frame-src 'self' https://www.google.com`,
  and the gate only reduces what loads.

## Files to add or change, and tests

### Production files

| File                                                                                                  | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/src/lib/consent.ts`                                                                         | Export `ConsentValue`. Add a module-level `Set<() => void>` of listeners and `subscribeConsent(listener): () => void`. It adds the listener and a `window` `storage` listener that calls it when `event.key === "analytics-consent"` or `event.key === null` (`localStorage.clear()`), and returns an unsubscribe that removes both. `setConsentPreference` notifies every listener after the write, even when the write threw. `getConsentPreference` and `updateGtagConsent` are unchanged.                                                                                                                                                                                        |
| `apps/web/src/hooks/use-consent-preference.ts` (new)                                                  | `useConsentPreference(): ConsentValue \| null \| "pending"`, which is `useSyncExternalStore(subscribeConsent, getConsentPreference, () => "pending")`. Nothing else.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/src/components/shared/consent-banner/ConsentBanner.tsx`                                     | Replace the local `emptySubscribe` + `useSyncExternalStore` with `useConsentPreference()`. Keep `dismissed`, which still hides the banner when storage cannot be written. Behaviour and markup are otherwise unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `apps/web/src/components/shared/vercel-insights/ConsentGatedVercelInsights.tsx` (new, `"use client"`) | Renders `<SpeedInsights /><Analytics />` (same imports as today) only when `useConsentPreference() === "granted"`; otherwise `null`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/src/components/shared/vercel-insights/index.ts` (new)                                       | `export * from "./ConsentGatedVercelInsights";`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `apps/web/src/app/[locale]/layout.tsx`                                                                | Drop the `@vercel/analytics/react` and `@vercel/speed-insights/next` imports. Replace L153-154 with `<ConsentGatedVercelInsights />` in the same position (inside `ThemeProvider`, after `NextIntlClientProvider`). The consent default script, GTM and the rest stay as they are.                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web/src/components/features/community-event/ConsentGatedMap.tsx` (new, `"use client"`)          | Props: `embedUrl`, `title`, `mapsUrl`, `address`, `openLinkLabel` (all `string`, readonly). When `useConsentPreference() === "granted"` it renders today's `<iframe>` with exactly the attributes listed in AC 3. Otherwise it renders the placeholder: a `div` with the same height classes (`h-[400px] w-full lg:h-[450px]`), centred column, muted background (`bg-gray-50 dark:bg-slate-800`), `MapPinIcon` (heroicons outline, already used in the file), the `address` text, and `<a href={mapsUrl} target="_blank" rel="noopener noreferrer">{openLinkLabel}</a>` styled as a primary text link, with a focus-visible ring. It contains no `<img>` and loads no remote asset. |
| `apps/web/src/components/features/community-event/CommunityEvent.tsx`                                 | Stays an async server component. Inside the existing wrapper `div` (kept as is), replace the `<iframe>` with `<ConsentGatedMap embedUrl={mapEmbedUrl} title={t("map-title")} mapsUrl={…} address={…} openLinkLabel={t("map-open-link")} />`. `address` = `[addressLine1, ...locationParts].join(", ")`. `mapsUrl` = `location.googleMapsUrl` when set, else `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`. The map side still renders only when `mapEmbedUrl` is set.                                                                                                                                                                             |
| `apps/web/public/locales/es-AR.json`                                                                  | `Connect.map-open-link`: `"Ver en Google Maps"`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `apps/web/public/locales/en-US.json`                                                                  | `Connect.map-open-link`: `"Open in Google Maps"`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

### Tests (and how each fails on the old code)

All unit tests run with `pnpm --filter @idcr/web test` (vitest, jsdom, RTL). Each test file clears
`localStorage` in `beforeEach`.

- **`apps/web/src/lib/consent.test.ts`** (new)
  - `subscribeConsent` listener fires once after `setConsentPreference("granted")`; after unsubscribe
    it no longer fires.
  - A dispatched `StorageEvent` with `key: "analytics-consent"` fires the listener, and so does one
    with `key: null`. One with `key: "other"` does not.
  - `getConsentPreference()` returns `null` for an unexpected stored value (`"yes"`), and
    `"granted"`/`"denied"` for valid ones.
  - _Fails on old code:_ `subscribeConsent` is not exported, so the import is `undefined` and the
    calls throw.
- **`apps/web/src/components/shared/vercel-insights/ConsentGatedVercelInsights.test.tsx`** (new).
  `vi.mock` both Vercel packages to render `data-testid` markers.
  - Nothing renders with no stored choice, and nothing with `"denied"`.
  - Both markers render with `"granted"` stored before render.
  - Starting from no choice, `act(() => setConsentPreference("granted"))` makes both markers appear
    with no re-mount, which proves the same-tab notifier.
  - `renderToString` (react-dom/server) with `"granted"` stored outputs neither marker, which proves
    the server snapshot is closed.
  - **Layout source guard:** reading `src/app/[locale]/layout.tsx` as text, it does not import
    `@vercel/analytics` or `@vercel/speed-insights` and does render `<ConsentGatedVercelInsights`.
  - _Fails on old code:_ the component module does not exist (import fails), and the old layout
    imports both packages directly.
- **`apps/web/src/components/features/community-event/CommunityEvent.test.tsx`** (changed)
  - Replace "renders the Google Maps iframe…" with **no choice → no iframe**: the placeholder shows
    the address and a link whose `href` is `googleMapsUrl` (add `googleMapsUrl` to `baseEvent`),
    `target="_blank"`, `rel="noopener noreferrer"`, text `map-open-link`, and the container has no
    `img`.
  - **`"denied"` → no iframe**, placeholder shown.
  - **No `googleMapsUrl`** → link `href` is
    `https://www.google.com/maps/search/?api=1&query=Av.%20Ejemplo%201234%2C%20Palermo%2C%20Buenos%20Aires%2C%20Argentina`.
  - **`"granted"`** → iframe with `src` = `MAP_EMBED_URL`, `title` = `map-title`, `loading="lazy"`,
    `referrerpolicy="no-referrer-when-downgrade"`, `allowfullscreen`, and no placeholder link.
  - **Granted during the page view:** render with no choice, then `act(() =>
setConsentPreference("granted"))`, and the iframe appears.
  - **Server HTML:** `renderToString(<ConsentGatedMap … />)` with `"granted"` stored contains no
    `<iframe`.
  - Keep "omits the iframe when mapEmbedUrl is absent", extended so the placeholder link is absent too.
  - _Fails on old code:_ the old component renders the iframe in every consent state, so the no-choice,
    denied and server-HTML cases find an iframe and no placeholder link.
- **`apps/web/src/components/shared/consent-banner/ConsentBanner.test.tsx`** (new; protects the hook
  migration). Mock `next-intl` `useTranslations` to return the key.
  - With no choice the banner renders. Clicking `accept` stores `"granted"`, removes the banner, and
    calls `window.gtag("consent","update",{analytics_storage:"granted"})` (stub `window.gtag`). The
    same for `decline` with `"denied"`.
  - With a stored choice, the banner does not render and `gtag` gets the saved value on mount.
  - _Fails on old code:_ not a red test. It guards existing behaviour across the refactor, and the
    red proof comes from the three files above.
- **`apps/web/src/i18n/messages.test.ts`** (changed): asserts `Connect.map-open-link` exists in both
  locales. _Fails on old code:_ the key is missing.
- **`apps/web/e2e/public/consent-gating.spec.ts`** (new, Playwright project `e2ePublic`, runs against
  the PR preview via `BASE_URL`). For each locale (`es-AR`, `en-US`), record every request URL with
  `page.on("request")`. The forbidden patterns are
  `VERCEL = /va\.vercel-scripts\.com|vitals\.vercel-insights\.com|\/_vercel\/(insights|speed-insights)\//`
  and
  `MAPS = /^https?:\/\/(www\.)?google\.[a-z.]+\/maps|maps\.google\.com|maps\.googleapis\.com|maps\.gstatic\.com/`.
  1. **No choice:** fresh context, load `/<locale>` and `/<locale>/come-meet-us`, wait for
     `networkidle` plus 2 s. Zero `VERCEL` and zero `MAPS` requests, no `iframe`, and the banner
     is visible.
  2. **Declined via the banner:** fresh context, on `/<locale>/come-meet-us` click the decline
     button, reload, wait as above. Zero `VERCEL` and zero `MAPS` requests. The placeholder link is
     visible and its `href` starts with `https://www.google.com/maps` or `https://maps.app.goo.gl`, or
     is the CMS `googleMapsUrl`.
  3. **Granted via the banner, no reload:** fresh context, on `/<locale>/come-meet-us` click accept.
     The iframe with `title` = the locale's `Connect.map-title` appears, and requests matching
     `/_vercel/insights/script.js` and `/_vercel/speed-insights/script.js` are issued (assert issued,
     not status: Web Analytics enablement on the preview project is not this ticket's concern).
  4. **Granted, returning visitor:** `addInitScript` sets `localStorage['analytics-consent']="granted"`,
     load `/<locale>/come-meet-us`. The iframe appears and both Vercel script requests are issued.
  - When the page has no map (CMS `mapEmbedUrl` empty in that environment), the map assertions call
    `test.skip` with a reason. The Vercel assertions always run.
  - _Fails on old code:_ cases 1 and 2 see `/_vercel/insights/script.js`,
    `/_vercel/speed-insights/script.js` and `www.google.com/maps/embed` requests.

## Assumptions

- **The AC 1 hostnames are read as "any Vercel Analytics / Speed Insights traffic"**, which adds the
  same-origin `/_vercel/insights/` and `/_vercel/speed-insights/` paths. Source:
  `@vercel/analytics@1.5.0` and `@vercel/speed-insights@1.2.0` dist files (production script
  `/_vercel/*/script.js`; `va.vercel-scripts.com` is the debug/dev script). This makes the check
  stricter and does not change what is built.
- **Not granted means closed, including during SSR and before hydration.** The server snapshot is
  `"pending"` and gates treat it as not granted. Source: owner ruling 2 ("before any choice … make no
  request to Google") and the existing `ConsentBanner` server-snapshot pattern.
- **Storage unavailable means no consent (fail closed).** No in-memory fallback is added. Source:
  owner ruling 1 (load only on `"granted"`) and AC 4 (no second store).
- **The placeholder link falls back to a Google Maps search URL** built from the address when the CMS
  `googleMapsUrl` is empty. Source: `EventBannerLocationView.googleMapsUrl` is optional
  (`apps/web/lib/content/types.ts:137`), `Footer.tsx:104-106` already links out via `googleMapsUrl`, and
  owner ruling 2 asks for "a plain link out to Google Maps". A link makes no request until clicked.
- **The placeholder has no explanatory sentence and no "load map" button.** It shows the address
  and the link only. The owner ruled out click-to-load (granted consent is the opt-in), and there is
  no UI for changing a past choice, so a hint would point at an action the visitor cannot take.
  Source: owner brief 2026-12-10 ICR-138.
- **Banner copy is unchanged.** The policy discloses that accepting also enables the Vercel tools and
  the map. Source: owner rulings list no copy change; the ticket rules out a preferences UI.
- **Cross-tab updates are included** (`storage` event in `subscribeConsent`). It costs one listener,
  and it keeps tabs from disagreeing with the single store. Source: ticket Scope ("single source of
  truth"), scout risk note.
- **Revoking in another tab after the scripts loaded** unmounts the gates and the iframe, but the
  Vercel scripts already injected into `<head>` stay until reload. This is accepted: the site has no
  revoke UI, and the next page load honours the new value. Recorded in `gtm-ga4-setup.md`.
- **No changeset.** The commit type is `chore`, which maps to no changeset. Source:
  `docs/architecture/versioning.md` § Bump mapping.
- **Effective date.** The PR sets both locales' effective date and the `Last reviewed` footer to the
  PR's authoring date. The republishing human sets the real publish date per runbook step 4. Source:
  `docs/product/privacy-policy.md` § Publishing runbook.
- **`tasks/lessons.md` is gitignored** (`.gitignore:55`). A lesson, if any comes up, goes through the
  runner's `brief-add`, not a committed file.

## Documents to update

- **`docs/product/privacy-policy.md`**
  - Both locales, matching the shipped behaviour:
    - §1 "automatic collection": usage/performance tools run only if the visitor accepts.
    - §3 Vercel bullet: the usage-statistics and performance tools load **only if you accept**.
    - §3 Google bullet: the Google Maps map on "Vení a conocernos" / "Come meet us" loads **only if
      you accept**; otherwise the page shows a link to open the location in Google Maps, and Google
      receives nothing until you click it.
    - §3 "any provider that delivers content" line: Google Maps qualified to "if you accept".
    - §4 `analytics-consent`: also decides whether Vercel's tools and the map load.
    - §5: if you decline, or before you choose, Google stores no analytics cookies, Vercel's tools do
      not load, and the map does not load. Even if you decline, GTM still loads and sends cookieless
      signals, and Sentry keeps running. If you accept: GA cookies, Vercel's tools and the map.
  - Bump the effective date in both locales and the `Last reviewed` footer.
  - "Why this copy says what it says": rewrite rows L42 and L45 with current references (the
    `ConsentGatedVercelInsights` gate, the `layout.tsx` GTM line, `ConsentGatedMap.tsx`,
    `instrumentation-client.ts`) and add a row for the map gate.
  - Maintenance triggers: narrow L71 to "**Sentry** becomes consent-gated (today it is always on)".
    Add: "Vercel Analytics/Speed Insights or the Google Maps embed load without
    `analytics-consent === "granted"`, or another script is moved behind, or out from behind, that
    gate". Also add: "GTM is blocked on decline (today it loads under Consent Mode v2)".
- **`docs/architecture/gtm-ga4-setup.md` §5 (Consent Mode v2)**
  - §5.1: the same `analytics-consent` choice also gates Vercel Analytics/Speed Insights and the
    `/come-meet-us` map. Consent Mode still governs GTM only.
  - §5.3: add `use-consent-preference.ts`, `ConsentGatedVercelInsights.tsx`, `ConsentGatedMap.tsx` and
    the `subscribeConsent` notifier to the file list and the flow (step 4: the choice notifies
    subscribers, and the gates mount without a reload). Add the revoke-after-load note.
  - §5.5: add a Network-tab check (decline means no `/_vercel/insights`, `/_vercel/speed-insights` or
    Google Maps requests).
- **None else.** `docs/architecture/architecture.md:142` describes the CSP `frame-src` for the map,
  which is unchanged.

## Production steps

### At release time

- **Republish the privacy policy from the Ministry Admin Panel (human-only, needs
  `content:publish-protected`).** Do not run this before the release deploy that contains ICR-138 is
  live on `https://www.idcredentor.org`. Publishing earlier would tell visitors Vercel and the map
  are gated while production still loads them. Follow `docs/product/privacy-policy.md` § Publishing
  runbook: paste the updated es-AR and en-US copy into the protected topic `privacidad` / `privacy`,
  set the effective date in both locales to the Buenos Aires publish date (and correct the doc's date
  in a follow-up commit if it differs), preview, publish, then load `/es-AR/privacidad` and
  `/en-US/privacy` live and confirm §3–§5 match the doc.
- **Production spot check after the deploy (human, since QA is denied production).** In a fresh
  private window on `https://www.idcredentor.org/es-AR/come-meet-us`, click "Prefiero que no" and
  reload. The Network tab shows no `/_vercel/insights`, `/_vercel/speed-insights` or Google Maps
  requests, and the placeholder link is shown. In a second fresh window on
  `/en-US/come-meet-us`, click "That's fine". The map appears and `/_vercel/insights/script.js` loads.

### Not at release time

None.
