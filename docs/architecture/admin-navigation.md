# Admin responsive navigation — sidebar, bottom tab bar, and PWA shell

ICR-126 shipped the responsive shell (`Sidebar`, `MobileNav`, `MoreSheet`, active-route indicators)
and the initial web manifest. ICR-125 completed the admin PWA shell with maskable and iOS icons,
`viewport-fit=cover`, iOS standalone metadata, a zero-dependency PII-safe service worker, a
bilingual static offline fallback, and runtime Cache Storage cleanup on sign-out. Design records:
`tasks/specs/ICR-126-admin-responsive-nav.md` and `tasks/specs/ICR-125-admin-pwa-shell.md`.

## One `NAV_ITEMS` source of truth, two rendering surfaces

`apps/admin/src/components/shell/nav-items.ts` is a pure module — no `next-intl/server`, no rbac
lookups, nothing async — so its logic is unit-testable with zero mocks. It exports the `NavItem`
shape, the ordered `NAV_ITEMS` array, and `splitNavItems()`, the adaptive overflow rule both
`Sidebar` and `MobileNav` consume:

```ts
export const TAB_BAR_PRIMARY_MAX = 4; // link cells shown alongside the "More" trigger
export const TAB_BAR_FLAT_MAX = 5; // largest list that fits with zero overflow

export function splitNavItems(items: readonly NavItem[]): SplitNavItems {
  if (items.length <= TAB_BAR_FLAT_MAX) {
    return { primary: items, overflow: [] };
  }
  return {
    primary: items.slice(0, TAB_BAR_PRIMARY_MAX),
    overflow: items.slice(TAB_BAR_PRIMARY_MAX),
  };
}
```

The `≤5 → flat` / `>5 → 4 + More` split is deliberately **not** "always 4 + More": a user with a
small permission set (say, only `dashboard` and `settings`, both ungated) gets a flat two-tab bar,
not a bar with one real link plus a "More" sheet holding nothing useful. `NAV_ITEMS`'s array order
_is_ tab priority — there is no separate `primary: true` flag to keep in sync, so reprioritizing a
destination (e.g. promoting Calendar above Families) is a one-line reorder in `NAV_ITEMS`, not a
code restructure.

`splitNavItems` never filters by permission itself — the caller (`AppShell`, see below) must hand it
an already-filtered list. This keeps the function pure and boring: given 8 items it always returns
4+4; given 2 it always returns 2+0. The full 8-item admin nav splits as `[dashboard, people,
families, activities]` primary / `[calendar, users, roles, settings]` overflow.

## Why `NavLink` takes `children`, never a `NavItem`

This is the single most likely thing for a future "simplification" to break.
`apps/admin/src/components/shell/nav-link.tsx` is `"use client"` and is the _only_ route-aware
component in the shell. Its props are `href`, `className`, `activeClassName`, `inactiveClassName`,
and `children: ReactNode` — deliberately **not** a `NavItem`:

```ts
interface NavLinkProps {
  readonly href: string;
  readonly className?: string;
  readonly activeClassName?: string;
  readonly inactiveClassName?: string;
  readonly children: ReactNode;
}
```

`NavItem.icon` is typed `ComponentType<{ className?: string }>` — a function. React's RSC boundary
serializes props passed from a server component into a client component, and **functions cannot
cross that boundary**; passing a `NavItem` (or just its `icon` field) into `NavLink` throws at
runtime, not at compile time (TypeScript has no way to reject it — `ComponentType` typechecks fine
as a prop). `Sidebar` and `MobileNav` both stay server components precisely because they render the
`<Icon className="…" />` element and the translated label themselves, and hand `NavLink` the
_already-rendered_ `ReactNode` result as `children`. `ReactNode` — unlike a raw function — survives
the serialization boundary.

If a future change wants `NavLink` to accept a `NavItem` "for convenience," that change either (a)
forces `NavLink` itself to become the icon-rendering component (fine, but then every caller loses
the ability to vary icon size/wrapper per surface, which `Sidebar` — `h-4 w-4` — and `MobileNav` —
`h-5 w-5` — both currently do), or (b) breaks the build the moment a permission-gated item without
an icon override tries to render. Keep the `children`-based shape.

## `usePathname` must come from `@src/i18n/routing`, never `next/navigation`

The active-route rule lives in exactly one place, `nav-items.ts#isNavItemActive`, so `NavLink` and
`MoreSheet`'s trigger can never disagree about what counts as active (a Codex review finding — see
below — surfaced that `MoreSheet` originally had no active-state logic of its own):

```ts
export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
```

`NavLink` (and `MoreSheet`, see below) call it with `usePathname()` imported from `@src/i18n/routing`
(next-intl's `createNavigation` wrapper), which strips the locale prefix before returning the
pathname. `NAV_ITEMS` hrefs are locale-free (`/people`, `/families`, …). The raw `next/navigation`
`usePathname` returns the **unstripped** path — `/es-AR/people` — which matches none of `NAV_ITEMS`'s
hrefs. Swap the import and every nav item silently goes inactive: no error, no test failure locally
if you only render at `/` (which happens to work at both prefixed and unprefixed values by
coincidence of the `===` check), just a shell where nothing ever highlights. This mirrors the
repo-wide rule already in `CLAUDE.md` § Global Constraints: never `next/link` or `next/navigation` in
`apps/admin`, always the locale-aware wrappers.

Two related traps the active-match logic exists to avoid (both covered by `nav-items.test.ts` and
`nav-link.test.tsx`):

- **The `/` prefix trap.** A naive `pathname.startsWith(href)` with `href === "/"` matches _every_
  route, because every path starts with `/`. Dashboard gets an exact-equality check instead.
- **The `/peopleXYZ` trap.** `startsWith(href)` alone would light up `/people` for a route that
  merely shares a string prefix. The check is `startsWith(`${href}/`)` — with the trailing slash —
  so a deep route like `/people/123` keeps `/people` active, but a sibling route with the same
  prefix does not.

## `MoreSheet` is a controlled Dialog that closes itself two ways

`MoreSheet` originally rendered Radix's `<Dialog>` fully **uncontrolled** (no `open`/`onOpenChange`)
and had no pathname awareness at all — a post-PR Codex review (P2) caught that nothing could ever
close it. The trigger tap navigates via the `overflow` links rendered as its `children`, but `AppShell`
is rendered by the `(app)` layout, which Next.js does **not** remount on in-app navigation — only
`children` re-render — so the `MoreSheet` client component instance (and an uncontrolled Dialog's
open state) survives the tap. The result: navigating to an overflow destination (e.g. `/users`) left
the sheet, and its Radix focus trap, covering the newly loaded page until the user manually dismissed
it.

The fix makes the Dialog controlled and resets `open` whenever `usePathname()` returns a different
value than it did on the previous render:

```ts
const pathname = usePathname();
const [open, setOpen] = useState(false);
const [priorPathname, setPriorPathname] = useState(pathname);

if (pathname !== priorPathname) {
  setPriorPathname(pathname);
  setOpen(false);
}
```

This is deliberately **not** a `useEffect` — the repo's `react-hooks/set-state-in-effect` lint rule
(`pnpm lint`) forbids a bare `setState` call in an effect body. Comparing against a previous-value
state and calling `setState` directly in the render body is React's documented "adjusting state when
a prop changes" pattern: React bails out and re-renders with the reset state before committing, so
there is no extra painted frame where the sheet is still visibly open over the page the user just
navigated to. `more-sheet.test.tsx` pins this with the regression guard: open the sheet, re-render
with a different pathname, assert the dialog content is gone.

**The pathname-reset alone has a hole: re-selecting the route you're already on.** A round-2 Codex
review caught it — if the user opens More from `/users` and taps the **Users** link again, `pathname`
never changes, so the reset above never fires, and Radix does not auto-close a `Dialog` on a link
click inside `DialogContent`. The fix wraps `children` in a `div` with a capture-phase click handler
that closes the sheet whenever the click target is (or is inside) an anchor:

```tsx
<div
  onClickCapture={(event) => {
    if ((event.target as HTMLElement).closest("a")) {
      setOpen(false);
    }
  }}
  className="contents"
>
  {children}
</div>
```

Capture phase matters: the anchor still handles its own navigation, but the close fires regardless of
whether the destination route differs. Keyboard activation is covered for free — pressing Enter on a
focused link dispatches a `click` event, same as a pointer click. `className="contents"` (`display:
contents`) keeps the wrapper out of the box tree entirely, so `DialogContent`'s own `grid gap-2`
still applies directly between the links — the wrapper's children are promoted into the grid rather
than the wrapper itself becoming an extra grid item with its own gap-affecting box.
`more-sheet.test.tsx` pins both directions: clicking the current-route link closes the sheet even
though `pathname` is held constant across the interaction, and clicking a non-link area (the title)
does not close it.

The same Codex round also found the trigger had a single hardcoded `className` and no `aria-current`
— so on any of the (currently four) overflow destinations, the closed mobile bar showed **no** active
indication anywhere. `MoreSheet` now takes `overflowHrefs: readonly string[]` (the overflow items'
hrefs only — strings, so nothing crosses the RSC boundary illegally) and derives
`overflowHrefs.some((href) => isNavItemActive(pathname, href))` for its own `aria-current` +
`activeClassName`/`inactiveClassName`, mirroring `NavLink`'s prop shape exactly. `mobile-nav.tsx`
passes it the same `TAB_CLASS`/`"text-primary"`/`"text-foreground/70 hover:text-foreground"` strings
already used for the primary tabs, so the More cell is visually identical to its siblings.

## Permission filtering is resolved once in `AppShell` — and is still convenience only

`AppShell` (`apps/admin/src/components/shell/app-shell.tsx`) is `async`. It calls
`getSessionPermissions()` exactly once per request and filters `NAV_ITEMS` before handing the same
`items` array to both `Sidebar` and `MobileNav`:

```ts
const authz = await getSessionPermissions();
const granted = authz.ok ? authz.permissions : new Set<PermissionKey>();
const items = NAV_ITEMS.filter(
  (item) => !item.permission || granted.has(item.permission),
);
```

Resolving once and sharing the result is what guarantees the desktop rail and the mobile tab bar can
never disagree about what a signed-in user is allowed to see — there is exactly one filter
evaluation per request, not one per surface that could theoretically race or drift. If
`getSessionPermissions()` comes back not-`ok`, `granted` is an empty set and the nav degrades to only
the two ungated items (`dashboard`, `settings`) rather than throwing.

This filtering is **convenience only** — it hides links a user has no business seeing, nothing more.
The actual enforcement is `requirePermission()` inside each page (`docs/architecture/admin-rbac.md`).
A hidden nav item that a user reaches by typing the URL directly is still refused there. Do not treat
a nav item's absence/presence as a security boundary, and do not remove or weaken a page's
`requirePermission()` call on the theory that "the nav already hides it."

## The `fixed` tab bar, `main`'s padding, and why the flex column stays as-is

`MobileNav` renders `className="fixed inset-x-0 bottom-0 z-40 …"`. `main` in `AppShell` compensates
with bottom padding so the fixed bar never covers content: `p-6
pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-6`. This was a deliberate choice over the more
"modern" alternative of restructuring the outer flex column to `h-dvh overflow-hidden` with an
internal scroll region sized to the viewport minus the bar — that restructure changes **desktop**
scroll behavior too (the whole point of `h-dvh` is to pin the shell to the viewport), and desktop
scroll behavior is explicitly out of scope for this ticket. `fixed` + compensating padding gets the
mobile tab bar its guaranteed screen position with a one-line, desktop-invisible (`md:pb-6` reverts
to the original padding) change, at the cost of one magic-number coupling: if `MobileNav`'s height or
the `main` padding constant ever drift apart, content can be covered again. There is no shared
constant enforcing that relationship today — if you resize the tab bar, check `main`'s padding in the
same change.

**The bar's height must GROW by the safe-area inset, not just pad into it.** A round-2 Codex review
caught a preflight interaction: Tailwind's global preflight sets `box-sizing: border-box`, so a bar
declared as a bare `h-16` (fixed 4rem) plus `pb-[env(safe-area-inset-bottom)]` has that padding
**subtracted** from the 4rem rather than extending it — on a device with a home indicator (~34px
inset) the tabs' usable content height collapsed to ~30px while `TAB_CLASS` declares `min-h-11`
(44px), so the tabs overflowed into the padded, physically unsafe region. The height is
`h-[calc(4rem+env(safe-area-inset-bottom))]`, with `pb-[env(safe-area-inset-bottom)]` kept alongside
it — the bar's total (border-box) height now grows by the inset while a full 4rem of content stays
above the padded safe-area strip. `mobile-nav.test.tsx` pins the exact class string.

This changes the arithmetic against `main`'s padding above: the bar's total occupied height is now
`4rem + inset`, and `main`'s `pb-[calc(5rem+env(safe-area-inset-bottom))]` leaves exactly `1rem` of
clearance between content and the bar (`5rem − 4rem`) — unchanged from before, since both sides
carry the same `+ env(safe-area-inset-bottom)` term and it cancels out. No change was needed on the
`main` side; verify this arithmetic again if either constant (`4rem`/`5rem`) ever moves.

### Tab labels need `w-full`, not just `truncate`

The label span carries `w-full truncate text-center`, and the `w-full` is **load-bearing** — dropping
it silently reintroduces a layout bug that `truncate` alone cannot prevent.

`truncate` expands to `overflow: hidden; text-overflow: ellipsis; white-space: nowrap`. That
`nowrap` makes the span's **min-content width equal its max-content width**: with no legal break
point, the smallest the text can measure is its full length. The span is a shrink-to-fit flex item
under the tab's `items-center`, so its used width is
`min(max-content, max(min-content, available))` — and when the text is wider than the cell, both
`max-content` and `min-content` are that text width, so the expression collapses to the text width.
The box grows to the text rather than clipping it, `overflow: hidden` has nothing to clip, and the
label spills across neighbouring cells (grid items do not clip their children by default).

This is reachable in the default locale: a user permitted exactly three gated items gets the
five-tab flat bar including `Configuración` (~78px at `text-xs`), against a ~64px usable cell on a
360px-wide phone. `w-full` constrains the box to the cell so the ellipsis can finally engage, and
`text-center` restores the centering that `items-center` previously provided for the shrink-to-fit
box. `mobile-nav.test.tsx` asserts both classes on every tab label.

## The admin PWA shell (manifest, iOS metadata, PII-safe SW, and bilingual offline fallback)

`apps/admin/src/app/manifest.ts` sits at the **root** of `app/`, outside `[locale]/`, because the
Next.js manifest file convention requires it there and the browser fetches `/manifest.webmanifest`
once, with no locale context. Its `name`/`short_name`/`description` are therefore a fixed Spanish
string (`es-AR` is the site's default locale) rather than pulled from either message catalog — this
is a documented tradeoff, not an oversight.

### Icons and iOS standalone metadata (ICR-125)

- **Separate `any` and `maskable` manifest icons.** `manifest.ts` declares four distinct PNG
  entries (never a combined `"any maskable"` string): `icon-192.png` / `icon-512.png` (`purpose:
"any"`) and `icon-192-maskable.png` / `icon-512-maskable.png` (`purpose: "maskable"`). The
  maskable icons center `redentor_logo.png` on opaque `#f9fafb` at ~60% canvas width so the entire
  mark stays inside the W3C 40%-radius circular safe zone under Android adaptive masks.
  `manifest.test.ts` checks the PNG signature and IHDR dimensions of every referenced icon on disk.
- **180×180 `apple-touch-icon` and `viewport-fit=cover`.** `apps/admin/src/app/[locale]/layout.tsx`
  exports `viewport: Viewport` (`width: "device-width"`, `initialScale: 1`, `viewportFit: "cover"`,
  and light/dark `themeColor`: `#0059b3` / `#0f172a`) and wires `metadata.icons.apple` to the
  opaque 180×180 `/assets/img/apple-touch-icon.png`.
- **Next.js 16 `appleWebApp` quirk.** Verified in `next@16.2.11`, `metadata.appleWebApp.capable:
true` renders only `<meta name="mobile-web-app-capable" content="yes">` and omits the legacy
  iOS tag. `layout.tsx` therefore sets both `appleWebApp: { capable: true, title: "IDCR Admin",
statusBarStyle: "default" }` and `other: { "apple-mobile-web-app-capable": "yes" }`.
  `layout.metadata.test.ts` pins both alongside the 180×180 PNG dimensions on disk.

### Zero-dependency PII-safe service worker (`/sw.js`)

`apps/admin` builds with Next.js 16 + Turbopack, so Webpack-only `next-pwa` is incompatible.
Instead, `apps/admin/public/sw.js` is a small, zero-dependency, hand-audited script registered by
`<ServiceWorkerRegister />` (`apps/admin/src/components/pwa/service-worker-register.tsx`, mounted
in `[locale]/layout.tsx`; skipped only when `NODE_ENV === "development"` to avoid stale HMR chunks).

- **Headers & CSP:** `apps/admin/config/headers.js` pairs the `/:path*` baseline security headers
  with a `/sw.js` rule (`buildServiceWorkerHeaders()` in `apps/admin/config/securityHeaders.js`)
  setting `Content-Type: application/javascript; charset=utf-8`, `Cache-Control: no-cache, no-store,
must-revalidate`, and `Service-Worker-Allowed: /`. `buildAdminCsp()` adds `worker-src 'self'`
  without weakening `X-Frame-Options: DENY` or `frame-ancestors 'none'`. `apps/admin/eslint.config.mjs`
  declares Service Worker globals for `public/sw.js`.
- **Strict deny-by-default PII boundary:**
  - Never intercepts or caches non-`GET` requests, cross-origin requests, `/api` or `/api/*`,
    Next.js RSC / Router / Action requests (`RSC`, `Next-Router-State-Tree`,
    `Next-Router-Prefetch`, `Next-Action`, `_rsc`), `/sw.js`, `/manifest.webmanifest`, or requests
    carrying `Authorization` or `Range` headers.
  - Document navigations (`request.mode === "navigate"`) are always network-first and **never
    written to Cache Storage**; only network failure serves the precached public offline document.
  - Runtime cache (`idcr-admin-runtime-v1`) stores **only** same-origin static assets under
    `/_next/static/` and `/assets/` whose response is `200`, `type === "basic"`, not
    `no-store`/`private`, and not `text/html` or `text/x-component`.
- **Sign-out runtime cache cleanup:** `apps/admin/src/lib/pwa/cache-cleanup.ts` exports
  `clearAdminRuntimeCaches()` (deletes every `idcr-admin-runtime-*` bucket while preserving
  `idcr-admin-precache-*` so the public offline fallback still works on `/login`).
  `SignOutButton` (`apps/admin/src/components/shell/sign-out-button.tsx`) calls it best-effort
  only after `DELETE /api/auth/session` returns `response.ok` and before navigating to `/login`.

### Bilingual static offline fallback (`/offline/{es-AR,en-US}`)

Instead of an App Router `/[locale]/offline` page (which depends on unprecached hashed JS/CSS
chunks to hydrate a retry button and would pass through `intlMiddleware`), `apps/admin/src/app/offline/[locale]/route.ts`
statically prerenders (`dynamic = "force-static"`, `dynamicParams = false`) `/offline/es-AR` and
`/offline/en-US` from `apps/admin/src/lib/pwa/offline-html.ts` and the `offline` + `shell`
namespaces in `apps/admin/messages/{es-AR,en-US}.json`. Inline CSS mirrors `@idcr/ui`'s light/dark
tokens (`@media (prefers-color-scheme: dark)`) and safe-area insets; the retry button
(`#offline-retry`) is wired via the external precached `apps/admin/public/offline-retry.js`
(zero inline `<script>`). On `install`, `sw.js` precaches `/offline/es-AR`, `/offline/en-US`,
`/offline-retry.js`, and the five public icons with `{ credentials: "omit", cache: "reload" }`.

### The `proxy.ts` ↔ PWA bypass coupling — state this plainly

`apps/admin/src/proxy.ts`'s matcher (`"/((?!_next|_vercel|api|trpc).*)"`) catches
`/manifest.webmanifest`, `/sw.js`, `/offline-retry.js`, `/assets/img/*.png`, and
`/offline/{es-AR,en-US}`. Without unauthenticated bypasses, a signed-out visitor on `/login` gets
redirected to `/login` when fetching the manifest, icons, service worker, or offline shells —
silently breaking installability and SW precaching.

Two narrow allowlists protect this boundary:

1. `SAFE_ASSET_EXTENSIONS` (`isSafeAssetPath`) includes `"webmanifest"`, `"js"`, and `"png"` (and
   deliberately **never** `"html"`).
2. `PUBLIC_OFFLINE_PATHS` (`isPublicOfflinePath`) matches **only** exact `/offline/es-AR` and
   `/offline/en-US` (derived from `routing.locales`) and returns `NextResponse.next()` **before**
   both auth and `intlMiddleware` so SW precaching never mutates `NEXT_LOCALE`, while unknown paths
   like `/offline` or `/offline/fr-FR` still redirect 307 to `/login`.

`proxy.test.ts` pins every one of these paths — treat a failure there as a real regression.

## Deferred

- **iOS launch splash screens (`apple-touch-startup-image`).** Still deferred; `apple-touch-icon`,
  `viewport-fit=cover`, and `apple-mobile-web-app-capable` cover standalone launch chrome.
- **Tab priority reordering.** Currently follows `NAV_ITEMS`'s declaration order. If real usage shows
  a different destination should rank higher, reorder the array — no code change needed elsewhere.

## Related docs

- `docs/architecture/admin-rbac.md` — `requirePermission()` as the actual enforcement gate this
  nav's filtering is only ever a convenience layer in front of.
- `docs/architecture/admin-auth.md` — `getSessionPermissions()`'s session resolution.
- `docs/architecture/i18n.md` — the next-intl setup `@src/i18n/routing`'s `Link`/`usePathname` wrap.
- `docs/architecture/design-system.md` — the shared token contract `Sidebar`/`MobileNav` style
  against (`bg-sidebar-accent`, `bg-accent`, etc.).
