# ICR-152 — Type the /api/subscribe JSON response so the body shape is compiler-checked

**Linear:** https://linear.app/divinelab/issue/ICR-152 · **Type:** Task · **Commit type:** `chore` ·
**Size:** small · **Risk:** sensitive (`apps/web/src/app/api/**`, `apps/web/src/service/**`)

Type-only change. The route already takes its message-key **values** from `SUBSCRIBE_BANNER_KEYS`
(ICR-148); this ticket makes the body **shape** a declared contract that the route and the client
both import, so a misspelled field or a wrong value fails `pnpm type-check`.

Verified against the installed `next@16.4.5`
(`apps/web/node_modules/next/dist/server/web/spec-extension/response.d.ts:10-18`):
`static json<JsonBody>(body: JsonBody, init?): NextResponse<JsonBody>`, and `Body` is stored
structurally in `[INTERNALS].body?: Body`, so `NextResponse<A>` is assignable to `NextResponse<B>`
only when `A` is assignable to `B`. A `tsc` probe in this worktree (deleted, not committed) confirmed:

| Written in the route                                                                           | Result                                                  |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `NextResponse.json<Union>({ messagekey: KEY })`                                                | TS2353 excess property — red                            |
| `NextResponse.json<Union>({ messageKey: "SubscribeBanner.nope" })`                             | TS2322 not a `SubscribeBannerKey` — red                 |
| `NextResponse.json<Union>({ messageKey: KEY, success: true })`                                 | **compiles** (union excess check accepts either member) |
| `NextResponse.json<ErrorBody>({ messageKey: KEY, success: true })`                             | TS2353 — red                                            |
| `NextResponse.json<SuccessBody>({ success: false })`                                           | TS2322 — red                                            |
| untyped `NextResponse.json({ foo: 1 })` returned from a `Promise<NextResponse<Union>>` handler | TS2322 — red                                            |

Hence the design: each call passes its **branch member** type (stricter than the union), and the
handler's return type is annotated with the **union** (so a sixth, untyped response also fails).

## 1. Reading of each acceptance criterion

1. **AC1 — one declared contract, typos fail type-check.** A new type-only module
   `apps/web/src/service/subscribe.types.ts` declares, per CLAUDE.md (interfaces, `readonly`, no
   enums/classes):
   - `SubscribeSuccessBody { readonly success: true }`
   - `SubscribeErrorBody { readonly messageKey: SubscribeBannerKey }` (`import type` from
     `@src/i18n/messageKeys/subscribeBanner`)
   - `type SubscribeResponseBody = SubscribeSuccessBody | SubscribeErrorBody`

   In `route.ts` every one of the 5 calls passes an explicit type argument — the 200 call
   `NextResponse.json<SubscribeSuccessBody>(…)`, the four 400/409/400/500 calls
   `NextResponse.json<SubscribeErrorBody>(…)` — and `POST` is declared
   `Promise<NextResponse<SubscribeResponseBody>>`. Then `messagekey` (wrong name), a string that is
   not a `SubscribeBannerKey` (wrong value), `success: false`, an extra field, or a new untyped
   response each fail `pnpm type-check`. "One declared contract" = the one module; the member
   interfaces are parts of it, not parallel declarations.

2. **AC2 — wire unchanged.** No value, status, header or `init` argument changes; only type
   arguments and the return annotation are added, which erase at compile time. `route.test.ts`
   (full-body `toEqual`s) and `email.test.ts` (statuses) pass with no edit to either file.
3. **AC3 — client consumes the contract and keeps its fallback.** `apps/web/src/service/subscribe.ts`:
   - `SubscribeResult` stays the form's UI-state type (`success: boolean`, consumed unchanged by
     `SubscribeBanner.tsx` via `SubscribeState`), but its `messageKey` is derived by indexed access:
     `messageKey?: SubscribeErrorBody["messageKey"]` — no hand-written copy of a body field remains.
   - The parsed error body is no longer implicit `any`: it is typed as the shared error interface
     with every field `unknown` (e.g. `{ readonly [K in keyof SubscribeErrorBody]?: unknown } | null`),
     so reading a misspelled field (`data?.messagekey`) fails to compile while the wire is still
     treated as untrusted.
   - The runtime check is kept: the key is accepted only when it is a string found in `KNOWN_KEYS`;
     otherwise — missing key, unknown key, non-string, non-JSON body, `null` body, or `fetch`
     throwing — the result is `{ success: false, messageKey: SUBSCRIBE_BANNER_KEYS.ERROR_UNEXPECTED }`,
     exactly as today. The `.catch(() => ({}))` on `response.json()` and the outer `try/catch` stay.
     A small type guard may replace the `as SubscribeBannerKey` cast; the decision per input must
     not change.
4. **AC4 — negative check.** Proven both ways:
   - a committed type-assertion file `apps/web/src/service/subscribe.types.test-d.ts` with
     `@ts-expect-error -- <reason>` directives on a misspelled field, a non-key string, an extra
     field on the error member, and `success: false`, plus positive controls (each of the 5 real
     bodies) that compile with no directive. `tsc` covers it (`apps/web/tsconfig.json` includes
     `**/*.ts`); Vitest does not collect it (its include is `*.{test,spec}.{ts,tsx}`); it is never
     imported, so nothing runs or ships.
   - a red/revert in the run notes: change one `messageKey` to `messagekey` in `route.ts`, run
     `pnpm type-check`, record the TS2353 line, revert (`git diff --exit-code` on `route.ts` after).
5. **AC5 — checks and locales.** `pnpm type-check`, `pnpm lint`, `pnpm test:local`,
   `pnpm build:local` all exit 0; `git diff origin/main...HEAD -- apps/web/public/locales/` is empty.

## 2. Files and tests

| File                                                   | Change                                                                                                                                                                 |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/service/subscribe.types.ts` (new)        | The three declarations above; type-only (no runtime export); a doc comment naming both importers and `docs/architecture/forms-and-email.md`.                           |
| `apps/web/src/app/api/subscribe/route.ts`              | `import type` the contract; explicit member type argument on all 5 `NextResponse.json` calls; `POST(...): Promise<NextResponse<SubscribeResponseBody>>`. Nothing else. |
| `apps/web/src/service/subscribe.ts`                    | `import type { SubscribeErrorBody }`; derive `SubscribeResult.messageKey`; type the parsed body as above; same fallback decisions.                                     |
| `apps/web/src/service/subscribe.types.test-d.ts` (new) | Committed negative/positive type assertions (AC4).                                                                                                                     |
| `apps/web/src/service/subscribe.test.ts` (new)         | Unit tests of the client `subscribe()` (AC3), see below.                                                                                                               |
| `docs/architecture/forms-and-email.md`                 | One line naming the contract (see § Documents to update).                                                                                                              |

Not touched: `subscribeBanner.ts`, `SubscribeBanner.tsx`, `route.test.ts`, `email.test.ts`,
`SubscribeBanner.test.tsx`, locale JSON, the contact form, other routes.

**Tests and how each fails on the old code**

- `subscribe.types.test-d.ts` — on the old code it does not compile (the contract module does not
  exist), and with the contract present but a directive removed, `pnpm type-check` reports the
  error that directive expects. Each directive is checked by removing it once and seeing the
  expected TS error (recorded in run notes), so no directive is satisfied by an unrelated error.
- Run-notes red/revert in `route.ts` — on the old code the `messagekey` typo passes
  `pnpm type-check` (the gap this ticket closes); on the new code it fails with TS2353.
- `subscribe.test.ts` (Vitest, jsdom, `fetch` stubbed with `vi.stubGlobal` and restored after each
  test) — cases: 200 → `{ success: true }`; POSTs `/api/subscribe` with body
  `JSON.stringify({ email, locale })`; 409 with `ERROR_ALREADY_SUBSCRIBED` → that key; error body
  `{}` → `ERROR_UNEXPECTED`; `{ messagekey: ERROR_ALREADY_SUBSCRIBED }` (the typo class) →
  `ERROR_UNEXPECTED`; unknown key string → `ERROR_UNEXPECTED`; non-string `messageKey` (e.g. `42`) →
  `ERROR_UNEXPECTED`; non-JSON body → `ERROR_UNEXPECTED`; JSON `null` body → `ERROR_UNEXPECTED`;
  `fetch` rejects → `ERROR_UNEXPECTED`. This is a characterisation test: it is meant to **pass on
  the old code too** (the change preserves behaviour); it fails if the client rewrite changes any
  fallback decision.
- Existing `route.test.ts`, `email.test.ts`, `SubscribeBanner.test.tsx` — unedited, must stay green.

## Assumptions

1. **Per-branch member type arguments plus a union return annotation**, not `json<SubscribeResponseBody>`
   on every call. The ticket says "e.g." and "the spec decides"; the probe above shows the union
   argument lets `{ messageKey, success: true }` through, and the member argument rejects it.
   Settled by the ticket's Suggested approach and the installed `next` declaration.
2. **Module name and place: `apps/web/src/service/subscribe.types.ts`**, the ticket's suggested name
   (ruling recorded 2026-12-24: shared, type-only, not route-local).
3. **`SubscribeResult`/`SubscribeState` stay as the UI type**; only `messageKey` derives from the
   contract (ruling recorded 2026-12-24).
4. **AC4 is proven by both** a committed `@ts-expect-error` file and a run-notes red/revert, since
   the committed file cannot live in `route.ts` without adding dead code to a production route.
   `@ts-expect-error` needs a description: `@typescript-eslint/ban-ts-comment` is on (error) in
   `apps/web/eslint.config.mjs`, default `allow-with-description`.
5. **Name `*.test-d.ts`**: the Vitest convention for type-only tests; outside this project's Vitest
   include, inside `tsc`'s. Settled by `apps/web/vitest.config.ts` and `apps/web/tsconfig.json`.
6. **A client unit test is added** although none existed: AC3 requires the fallback to still hold,
   `SubscribeBanner.test.tsx` mocks `subscribe()`, and the client's narrowing code is being
   rewritten. It adds no behaviour. Settled by AC3 and the scout's stray observation.
7. **No new Playwright spec.** The bodies are pinned by `route.test.ts`; the end-to-end check is
   the full local suite plus acceptance QA's API probe on the preview (see plan). A Playwright
   subscribe flow would write to Resend audiences or need them unset.
8. **No changeset**: `chore` maps to "no changeset" in `docs/architecture/versioning.md` (bump
   mapping table).

## Documents to update

- `docs/architecture/forms-and-email.md` (the `/api/subscribe` section, around lines 84-95): add one
  sentence that the success/error bodies are declared once as `SubscribeResponseBody` in
  `src/service/subscribe.types.ts`, imported (type-only) by both the route and
  `src/service/subscribe.ts`, so a field-name or value typo fails `pnpm type-check`.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

This change preserves behaviour: the `/api/subscribe` status codes, headers and JSON bodies
(`{ success: true }` 200; `{ messageKey: "SubscribeBanner.error-unexpected" }` 400/500;
`{ messageKey: "SubscribeBanner.error-already-subscribed" }` 409), the client's request and its
fallback to `ERROR_UNEXPECTED`, and the messages visitors see in es-AR and en-US must not change.
