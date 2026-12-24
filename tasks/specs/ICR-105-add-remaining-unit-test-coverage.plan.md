# ICR-105 — Plan

Spec: [`ICR-105-add-remaining-unit-test-coverage.md`](./ICR-105-add-remaining-unit-test-coverage.md).
All work happens inside the ticket worktree `.claude/worktrees/ICR-105`; zero production files are modified.

## Checkpoint 1 — Unit tests for `mailing.service.ts`, `sendgrid.adapter.ts`, and missing `RESEND_API_KEY`

- **Files touched:**
  - `apps/web/src/service/mailing.service.test.ts` (new)
  - `apps/web/src/service/mailing/sendgrid.adapter.test.ts` (new)
  - `apps/web/src/service/mailing/resend.adapter.test.ts` (edit)
- **Do:**
  1. Create `apps/web/src/service/mailing.service.test.ts`:
     - Mock `./mailing/sendgrid.adapter` and `./mailing/resend.adapter` using `vi.hoisted()` + `vi.mock()`.
     - In `beforeEach`: `vi.resetModules()`, clear/re-seed adapter factory mocks to return `{ sendEmail: sendGridSend }` / `{ sendEmail: resendSend }`, and stub `MAIL_PROVIDER` and `FROM_EMAIL` to `undefined`.
     - In `afterEach`: `vi.unstubAllEnvs()` and `vi.restoreAllMocks()`.
     - Dynamically import `await import("./mailing.service")` inside each test after stubbing the desired env vars, implementing tests M1–M8 from the spec.
  2. Create `apps/web/src/service/mailing/sendgrid.adapter.test.ts`:
     - Mock `@sendgrid/mail` default export with `vi.hoisted()` + `vi.mock("@sendgrid/mail", () => ({ default: { setApiKey, send } }))`.
     - In `beforeEach`: `vi.clearAllMocks()`, `vi.stubEnv("SENDGRID_API_KEY", "test-sendgrid-key")`.
     - In `afterEach`: `vi.unstubAllEnvs()`, `vi.restoreAllMocks()`.
     - Implement tests SG1–SG3 from the spec.
  3. Edit `apps/web/src/service/mailing/resend.adapter.test.ts`:
     - Keep all three existing ICR-170 tests unchanged.
     - Add test R4 covering unset (`undefined`) and empty (`""`) `RESEND_API_KEY` throwing `"RESEND_API_KEY is not defined in environment variables"` without calling `ResendMock`.
- **Verification:**
  - `pnpm --filter @idcr/web exec vitest run src/service/mailing.service.test.ts src/service/mailing/sendgrid.adapter.test.ts src/service/mailing/resend.adapter.test.ts`
  - `pnpm --filter @idcr/web type-check`
  - `pnpm --filter @idcr/web lint`
- **Commit:** `test(ICR-105): add unit tests for mailing.service, sendgrid.adapter, and missing RESEND_API_KEY`

## Checkpoint 2 — Extend `contact-form-email.service.test.ts` for recipient, payload, and failure paths

- **Files touched:**
  - `apps/web/src/service/contact-form-email.service.test.ts` (edit)
- **Do:**
  - Hoist `sendEmailMock` with `vi.hoisted()` and keep `vi.mock("./mailing.service", () => ({ sendEmail: sendEmailMock }))`.
  - Do **not** mock `@src/templates/template-engine` at file scope.
  - In `beforeEach`: `vi.resetModules()`, `sendEmailMock.mockReset().mockResolvedValue(true)`, `vi.stubEnv("CONTACT_FORM_RECIPIENT_EMAIL", "contact-inbox@example.org")`.
  - In `afterEach`: `vi.doUnmock("@src/templates/template-engine")`, `vi.unstubAllEnvs()`, `vi.restoreAllMocks()`.
  - Load `sendContactFormEmail` via dynamic `await import("./contact-form-email.service")` in each test so `RECIPIENT_EMAIL` is evaluated cleanly per test.
  - Preserve all three ICR-33 escaping tests (CF1–CF3) running the real `renderTemplate`.
  - Add CF4 (happy path asserting `to`, `subject`, `text`, real rendered `html`, `true` return, and zero `console.error`), CF5 (`sendEmail` resolves `false`), CF6 (`sendEmail` rejects → logs `console.error("Error preparing contact form email:", err)` and returns `false`), and CF7 (`vi.doMock("@src/templates/template-engine", ...)` throws → logs `console.error("Error preparing contact form email:", err)`, skips `sendEmail`, returns `false`).
- **Verification:**
  - `pnpm --filter @idcr/web exec vitest run src/service/contact-form-email.service.test.ts`
  - `pnpm --filter @idcr/web type-check`
  - `pnpm --filter @idcr/web lint`
- **Commit:** `test(ICR-105): cover contact-form-email payload and error paths`

## Checkpoint 3 — Mutation proof (diagnostic, no commit)

- **Files touched:** none committed (temporary mutations only, reverted before continuing).
- **Do:**
  - Temporarily apply one targeted mutation per source file to prove test teeth:
    1. `mailing.service.ts`: break `FROM_EMAIL` fallback or swap `sendgrid`/`resend` → confirm M1/M2/M7/M8 fail.
    2. `sendgrid.adapter.ts`: remove `if (!apiKey) throw` or return `true` in `catch` → confirm SG1/SG3 fail.
    3. `resend.adapter.ts`: remove `if (!apiKey) throw` → confirm R4 fails.
    4. `contact-form-email.service.ts`: omit `to: RECIPIENT_EMAIL` or return `true` in `catch` → confirm CF4/CF6/CF7 fail.
  - Revert all temporary production edits (`git checkout -- apps/web/src/service/mailing.service.ts apps/web/src/service/mailing/sendgrid.adapter.ts apps/web/src/service/mailing/resend.adapter.ts apps/web/src/service/contact-form-email.service.ts`).
- **Verification:**
  - Every mutation makes its targeted test(s) red.
  - After revert, `git diff origin/main -- ':!*.test.ts' ':!tasks/specs/**'` is empty and all four test files pass green.
- **Commit:** none.

## Checkpoint 4 — Docs, changeset check, and lesson (before first gate)

- **Files touched:** none committed (`tasks/lessons.md` is gitignored — write to `<mainRepoRoot>/tasks/lessons.md` only).
- **Do:**
  - Confirm `## Documents to update` is `None.` (no docs made stale).
  - Confirm no `.changeset/*.md` file is added (`chore` test-only per `docs/architecture/versioning.md`).
  - Record any lesson learned (or explicit "nothing learned" for `ICR-105`) in `<mainRepoRoot>/tasks/lessons.md` per canon rule 15. Never commit it.
- **Verification:**
  - `git status --porcelain` in the worktree is clean.
- **Commit:** none.

## Checkpoint 5 — Full verification stack and E2E/acceptance check

- **Files touched:** none.
- **Do:**
  - Run the full local verification suite from the worktree root:
    1. `pnpm type-check`
    2. `pnpm lint`
    3. `pnpm test:local`
    4. `pnpm build:local`
  - E2E checkpoint: no new Playwright E2E spec is added (unit-test-only ticket, zero production edits, and `qa.env.staging.liveIntegrationPolicy` is `"no-POST"` for email forms). If post-merge or preview QA runs, it confirms non-regression smoke on the website without submitting live emails.
- **Verification:**
  - All four commands exit 0 with zero errors or regressions.
  - All four acceptance criteria in the spec are satisfied.
- **Commit:** none (fix-ups, if any: `test(ICR-105): <fix summary>`).
