# ICR-152 — Plan

Spec: [`ICR-152-type-subscribe-response-body.md`](./ICR-152-type-subscribe-response-body.md).
Branch `chore/ICR-152-type-the-api-subscribe-json`. All commands from the worktree root unless noted.

## Checkpoint 1: client characterisation test (green on the old code)

- **Files:** `apps/web/src/service/subscribe.test.ts` (new).
- **Steps:**
  1. Write the cases listed in spec § 2 against the current `subscribe()`. Stub `fetch` with
     `vi.stubGlobal("fetch", vi.fn(...))` and `vi.unstubAllGlobals()` in `afterEach`; build
     responses with `new Response(body, { status })`. Import keys from `SUBSCRIBE_BANNER_KEYS`.
- **Verify:** `pnpm --filter @idcr/web exec vitest run src/service/subscribe.test.ts` passes on the
  **unchanged** client (it pins today's behaviour before the rewrite).
- **Commit:** `test(ICR-152): pin the subscribe client's fallback behaviour`

## Checkpoint 2: shared contract + typed route

- **Files:** `apps/web/src/service/subscribe.types.ts` (new),
  `apps/web/src/app/api/subscribe/route.ts`.
- **Steps:**
  1. Create the module with `SubscribeSuccessBody`, `SubscribeErrorBody`, `SubscribeResponseBody`
     (`readonly` fields, `import type { SubscribeBannerKey }`, no runtime exports), doc comment
     pointing to `docs/architecture/forms-and-email.md`.
  2. In `route.ts`: `import type { … } from "@src/service/subscribe.types"`; pass
     `<SubscribeSuccessBody>` to the 200 call and `<SubscribeErrorBody>` to the four error calls;
     annotate `POST(request: Request): Promise<NextResponse<SubscribeResponseBody>>`. No other edit.
  3. Red/revert for AC4: change one `messageKey` in `route.ts` to `messagekey`, run
     `pnpm type-check`, copy the TS2353 line into the run notes, revert, and confirm
     `git diff --exit-code -- apps/web/src/app/api/subscribe/route.ts` against the step-2 state.
     Also note that the same typo passes `pnpm type-check` on `main` (`git stash` or a scratch
     checkout of `main`), proving the gap existed.
- **Verify:** `pnpm type-check` passes;
  `pnpm --filter @idcr/web exec vitest run src/app/api/subscribe` passes with
  `git diff origin/main -- apps/web/src/app/api/subscribe/route.test.ts apps/web/src/app/api/subscribe/email.test.ts`
  empty.
- **Commit:** `chore(ICR-152): declare the subscribe response contract and type the route`

## Checkpoint 3: client consumes the contract

- **Files:** `apps/web/src/service/subscribe.ts`.
- **Steps:**
  1. `import type { SubscribeErrorBody } from "./subscribe.types"` (or the `@src/` alias).
  2. `SubscribeResult.messageKey?: SubscribeErrorBody["messageKey"]`; `success: boolean` and
     `SubscribeState` unchanged.
  3. Type the parsed body as the error interface with `unknown` fields (or `null`), keep
     `.catch(() => ({}))`, keep the `typeof === "string" && KNOWN_KEYS.includes(...)` check and the
     `ERROR_UNEXPECTED` fallback; a type guard may replace the `as SubscribeBannerKey` cast.
- **Verify:** `pnpm type-check`; checkpoint-1 test still green unedited;
  `SubscribeBanner.test.tsx` green; `git diff origin/main -- apps/web/src/components/shared/subscribe-banner/`
  empty; `grep -n "any" apps/web/src/service/subscribe.ts` shows no `any`.
- **Commit:** `chore(ICR-152): type the subscribe client's error body against the shared contract`

## Checkpoint 4: committed negative type assertions

- **Files:** `apps/web/src/service/subscribe.types.test-d.ts` (new).
- **Steps:**
  1. Positive controls (no directive): the five real bodies through
     `NextResponse.json<SubscribeSuccessBody>(…)` / `NextResponse.json<SubscribeErrorBody>(…)`, and
     a function returning `Promise<NextResponse<SubscribeResponseBody>>` from both member kinds.
  2. Negative cases, each inside an exported function (so nothing runs at import and no
     unused-variable warning), with `// @ts-expect-error -- <why>` directly above the faulty line:
     `messagekey` on the error member; `messageKey: "SubscribeBanner.not-a-key"`; error member with
     extra `success: true`; success member with `success: false`; an untyped `NextResponse.json({ foo: 1 })`
     returned from a `Promise<NextResponse<SubscribeResponseBody>>` function.
  3. For each directive, delete it once, run `pnpm type-check`, record the expected TS code (TS2353
     or TS2322) in the run notes, restore it.
- **Verify:** `pnpm type-check` and `pnpm lint` pass; `pnpm --filter @idcr/web test` does not
  collect the file (no "no test suite found" failure).
- **Commit:** `test(ICR-152): add committed type assertions for the subscribe contract`

## Checkpoint 5: documents, changeset, lesson (before the first gate)

- **Files:** `docs/architecture/forms-and-email.md`; no `.changeset/*.md`; lesson file or none.
- **Steps:**
  1. Add the one sentence from spec § Documents to update to the `/api/subscribe` section.
  2. Changeset: none — `chore` maps to "no changeset" in `docs/architecture/versioning.md`; say so
     in the PR body.
  3. Lesson (canon rule 15): if something non-obvious surfaced, add one entry to the project's
     lessons file in the main checkout (`tasks/lessons.md`, gitignored, never committed); otherwise
     record "lesson: none" with the reason in the run notes and the PR body. Candidate if confirmed
     during implementation: "`NextResponse.json<Union>` lets an object carrying fields of both
     members through; pass the branch member type."
- **Verify:** `pnpm exec prettier --check docs/architecture/forms-and-email.md`.
- **Commit:** `docs(ICR-152): name the subscribe response contract in forms-and-email`

## Checkpoint 6: end-to-end and full local verification (before the first gate)

- **Files:** none (verification only).
- **Steps & verify:**
  1. Scope guard: `git diff --name-only origin/main...HEAD` lists only the spec, plan, the five
     files of spec § 2 and `forms-and-email.md`; `git diff origin/main...HEAD -- apps/web/public/locales/`
     is empty (AC5).
  2. `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local` all exit 0
     (`docs/architecture/local-checks.md`; serialize `build:local` if another run shares Docker/ports).
  3. End-to-end (acceptance QA, API): on the `idc-redentor-web` preview, `POST /api/subscribe` with
     an invalid body (`{"email":"not-an-email"}`) and with a non-JSON body returns 400 and the exact
     bytes `{"messageKey":"SubscribeBanner.error-unexpected"}`, identical to staging. These paths
     never reach Resend. 200/409 are not probed live (they would write to a Resend audience); they
     are pinned by `route.test.ts`.
- **Commit:** none.

## Production steps

None at release time and none outside it (spec § Production steps).
