# ICR-99 — React #418 on blog/sermon detail pages: prove ShareButton hydrates cleanly

> Ticket: [ICR-99](https://linear.app/divinelab/issue/ICR-99) · branch `fix/ICR-99-fix-react-418-hydration-mismatch`
> · tier standard · autonomy full. Owner ruling 2026-12-09 (owner-brief-pending): re-scoped to the
> blog and sermon detail pages; ship the ShareButton hydration + native-share/dialog tests **even if**
> #418 no longer reproduces live after ICR-103; verify live on staging; fix any mismatch that remains.

## Context

`ShareButton` (`apps/web/src/components/features/blog-post-details/ShareButton.tsx`) reads
`canNativeShare` with `useSyncExternalStore(noop, () => !!navigator.share, () => false)`. The ticket's
premise ("server snapshot false, client true → mismatch") is most likely wrong: during hydration React
renders with `getServerSnapshot`, so the first client render matches the server HTML, and React then
re-renders with the client snapshot. In addition, the two branches differ in markup only by the closed
headlessui `Dialog`, which renders nothing while `open={false}`. The live #418s reported in ICR-39/46 QA
were dates formatted in the runtime zone, fixed by ICR-103 (`utils/formatDate.ts`, `i18n/request.ts`
pinned to UTC). `PostActions` is the only consumer of `ShareButton`; it is used by
`BlogPostDetails` (`/blog/[slug]`) and `sermon-details/SermonDetails` (`/predicas/[slug]`).

## 1. Reading of the acceptance criteria

**AC1 — no #418 / hydration error on `/blog/[slug]` and `/predicas/[slug]`, es-AR and en-US, UTC and
America/Argentina/Buenos_Aires, desktop and mobile (`navigator.share` present).**
Proven by live acceptance QA on staging (the owner asked for it): open one blog post and one sermon
detail page in each locale, under each of the two browser timezones (emulated), at a desktop viewport
without `navigator.share` and a mobile viewport with `navigator.share` defined — 2 pages × 2 locales ×
2 zones × 2 devices = 16 loads — and record the console for each: no `Minified React error #418`, no
`Hydration failed`/`did not match`/`hydrated but some attributes` text. The implementer runs this same
matrix once **before** changing anything (checkpoint 1) to decide whether a code fix is needed. If any
load shows a mismatch, its source component is found and fixed in this ticket (whether or not it is
`ShareButton`), because the AC names the pages, not the component. The home page is out of scope
(resolved by ICR-103).

**AC2 — native share (mobile) vs dialog (desktop) works and is covered by component/hydration tests in
`ShareButton.test.tsx`.**
Extend the existing file (keep its three `buildShareUrl` tests) with:

- a **hydration** suite: server-render `ShareButton` to a string, hydrate it with `hydrateRoot` into a
  jsdom container, and assert zero `onRecoverableError` calls and zero hydration-related
  `console.error` calls — with and without `navigator.share`, in both locales;
- a **behaviour** suite: with `navigator.share` the trigger calls `navigator.share({ title, url })`, no
  dialog opens, and `trackEvent` gets `method: "native"`; without it the trigger opens a dialog with the
  five options (Copy link, Facebook, WhatsApp, X, Email) and the close button closes it.

## 2. Files to add or change, and the tests

| File                                                                      | Change                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/components/features/blog-post-details/ShareButton.test.tsx` | Add the hydration and behaviour suites below.                                                                                                                                                                                         |
| `apps/web/src/components/features/blog-post-details/ShareButton.tsx`      | **No change expected.** Changed only if checkpoint 1 or the new hydration test finds a real mismatch caused by it; then the fix keeps SSR and first client render identical (the `useSyncExternalStore` server snapshot idiom stays). |
| any other detail-page component                                           | Only if checkpoint 1 finds a mismatch that originates there.                                                                                                                                                                          |
| `docs/architecture/code-patterns-and-conventions.md`                      | §4 status note (see Documents to update).                                                                                                                                                                                             |

Test set-up (all in `ShareButton.test.tsx`):

- `vi.mock("@src/lib/analytics", () => ({ trackEvent: vi.fn() }))` and
  `vi.mock("@src/hooks/use-toast", () => ({ toast: vi.fn() }))`.
- i18n through the real `NextIntlClientProvider` with the real messages from the `es-AR` and `en-US`
  locale JSON files (as `app/[locale]/error.test.tsx` does with the real `next-intl`), so both locales
  are exercised and the `BlogPostActions` keys must exist.
- `next/image` stubbed as a plain `<img>` (as `AuthorInfo.test.tsx` does).
- `navigator.share` defined with `Object.defineProperty(navigator, "share", { value: vi.fn(), configurable: true })`
  per test and deleted in `afterEach`; `navigator.clipboard.writeText` stubbed the same way for the copy test.

Tests and how each fails on the old (current) code or under a mutation:

| #   | Test                                                                                                                                                                                                                             | Fails when                                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H0  | **Harness control:** a tiny component whose text changes between `renderToString` and `hydrateRoot` makes the harness report a mismatch.                                                                                         | The harness is blind (e.g. errors not captured) — guards the other H tests from passing vacuously.                                                                           |
| H1  | es-AR and en-US, no `navigator.share`: hydrate → no recoverable error, no hydration `console.error`.                                                                                                                             | SSR markup and first client render differ on desktop.                                                                                                                        |
| H2  | es-AR and en-US, `navigator.share` present at hydration: same assertions; then, after hydration settles, clicking the trigger calls `navigator.share` and no dialog appears (the post-hydration switch to native mode happened). | First client render reads the client value instead of the server snapshot and the branches differ in markup; or the component never switches to native mode after hydration. |
| B1  | Native: click trigger → `navigator.share` called once with `{ title, url: "<origin>/<locale>/<basePath>/<slug>" }`; `trackEvent("blog_post_share", { slug: likeKey, method: "native" })`; no `role="dialog"`.                    | `canNativeShare` hard-coded false or the native handler is broken.                                                                                                           |
| B2  | Native cancel: `navigator.share` rejects with an `AbortError` → no `console.error`, no `trackEvent`.                                                                                                                             | AbortError is logged or tracked.                                                                                                                                             |
| B3  | Desktop: click trigger → `role="dialog"` with the localized title and five option buttons (Copy link/Copiar enlace, Facebook, WhatsApp, X, Email/Correo per locale JSON); close button removes the dialog.                       | `canNativeShare` hard-coded true, the dialog no longer opens, or an option is missing.                                                                                       |
| B4  | Desktop copy link: clicking Copy link writes the share URL to `navigator.clipboard`, calls `toast`, tracks `method: "copy_link"`, and closes the dialog.                                                                         | Copy handler broken.                                                                                                                                                         |

Honest red-proof note: because the current code is believed correct, H1/H2/B1–B4 are expected to
**pass on the old code**; they are regression guards the owner asked for. Their teeth are shown by H0
and by the mutations in the table (the implementer runs at least "hard-code `canNativeShare` to
`false`" → B1/H2 go red, and "to `true`" → B3 goes red, then reverts). If H1/H2 go red on the old
code, that is a real mismatch and `ShareButton.tsx` is fixed in this ticket.

**Outcome:** checkpoint 1 (the 16-load staging matrix) found no #418 or hydration error, and H1/H2
found no mismatch, so checkpoint 3 was skipped and no production code changed.

## Assumptions

1. **Tests-only is an acceptable outcome.** If the staging matrix (checkpoint 1) and H1/H2 find no
   mismatch, the PR changes only tests and docs. Source: owner ruling 2026-12-09 in
   `.yoke/runs/_project/owner-brief-pending.md` ("even if React #418 no longer reproduces live after
   ICR-103, ship a small PR adding ShareButton hydration and … tests").
2. **Timezone coverage is a live-QA concern, not a unit-test one.** `ShareButton` renders no dates; the
   UTC/Buenos Aires dimension of AC1 is proved by browser timezone emulation on staging. Source: AC1
   text and ICR-103 (`docs/architecture/i18n.md` §formatDate).
3. **"Mobile" = a browser where `navigator.share` exists.** Emulated in QA by a mobile viewport/UA
   with `navigator.share` defined before page scripts run when the emulated browser lacks it. Source:
   AC1 wording "mobile (`navigator.share` available)".
4. **Changeset follows the outcome.** Tests/docs only → no changeset (`docs/architecture/versioning.md`:
   `test`/`docs` → no changeset). Any production code fix under `apps/web` → a `patch` changeset for
   `@idcr/web`.
5. **The `blog_post_share` event name on sermon pages is left as is** (out of scope; a stray, not
   fixed here). Tests assert the current name.
6. **Staging is the QA target** (`config.qa.env.staging`, staging.idcredentor.org); production stays
   hard-denied. Pre-merge QA may use the PR preview per `qa.apps` routing; the owner asked for staging.

## Documents to update

- `docs/architecture/code-patterns-and-conventions.md` §4 — replace the "ShareButton
  `useSyncExternalStore` hydration mismatch (React #418) is tracked in ICR-99" sentence with the
  finding: the idiom is hydration-safe (React hydrates with the server snapshot, then re-renders with
  the client one), now covered by hydration tests in `ShareButton.test.tsx`; the #418s seen in
  ICR-39/46 QA were the runtime-zone dates fixed by ICR-103. If checkpoint 1 finds and fixes a real
  mismatch, describe that instead.
- `tasks/lessons.md` (gitignored, local only — updated, not committed) — one line: verify a hydration
  hypothesis with a renderToString→hydrateRoot test before "fixing" `useSyncExternalStore`.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

This change preserves behaviour: checkpoint 1 and the H1/H2 hydration tests found no mismatch,
checkpoint 3 was skipped, and no production code changed — only `ShareButton.test.tsx`, the §4 note in
`docs/architecture/code-patterns-and-conventions.md`, and this spec and plan. `ShareButton`'s rendered
markup, its native-share vs dialog branching, its share URLs and its analytics events are unchanged.
The new tests pass on the old code by design; their strength comes from H0 and the recorded mutation
proof M1–M4, under which they go red.
