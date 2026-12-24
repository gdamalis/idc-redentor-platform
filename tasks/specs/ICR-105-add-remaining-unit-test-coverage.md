# ICR-105 — Add remaining unit test coverage for transactional email layer

> Ticket: [ICR-105](https://linear.app/divinelab/issue/ICR-105) · branch `chore/ICR-105-add-remaining-unit-test-coverage`
> · commit type `chore` · test-only (zero production code changes).

## 1. Reading of the acceptance criteria

**AC1 — `mailing.service.ts` adapter-selection and `from`-default paths are unit-tested with adapters mocked.**
Add `apps/web/src/service/mailing.service.test.ts` with `./mailing/sendgrid.adapter` and `./mailing/resend.adapter` mocked via `vi.hoisted()` + `vi.mock()`. Because `mailing.service.ts` reads `process.env.FROM_EMAIL` at module import time (`DEFAULT_FROM_EMAIL`) and caches `emailAdapter` in a module-scoped singleton, each test isolates module state with `vi.resetModules()`, `vi.stubEnv()`, and dynamic `await import("./mailing.service")`. Cover:

- `MAIL_PROVIDER="sendgrid"` selects `createSendGridAdapter()`, delegates to its `sendEmail`, and propagates both `true` and `false` return values.
- `MAIL_PROVIDER="resend"` selects `createResendAdapter()`, delegates to its `sendEmail`, and propagates both `true` and `false` return values.
- Missing (`undefined` / `""`) `MAIL_PROVIDER` rejects with `"MAIL_PROVIDER is not defined in environment variables"` without constructing either adapter.
- Invalid `MAIL_PROVIDER` (e.g. `"mailgun"`) rejects with `"Invalid MAIL_PROVIDER: mailgun. Must be 'sendgrid' or 'resend'"` without constructing either adapter.
- Singleton reuse: consecutive `sendEmail` calls on the same module instance construct the adapter factory only once and reuse the cached adapter (even if `MAIL_PROVIDER` changes in `process.env` afterward).
- Three-tier `from` fallback: explicit `emailContent.from` wins over `process.env.FROM_EMAIL`; `process.env.FROM_EMAIL` (set before module load) wins over the constant; when both are absent, `FROM_EMAIL` (`"no-reply@notifications.idcredentor.org"`) is used. All other `EmailContent` fields (`to`, `subject`, `text`, `html`) pass through unchanged.

**AC2 — `sendgrid.adapter.ts` is unit-tested with `@sendgrid/mail` mocked (no real emails sent).**
Add `apps/web/src/service/mailing/sendgrid.adapter.test.ts` mocking the default export of `@sendgrid/mail` (`{ default: { setApiKey, send } }`). Cover:

- Missing (`undefined` / `""`) `SENDGRID_API_KEY` throws synchronously `"SENDGRID_API_KEY is not defined in environment variables"` without calling `sgMail.setApiKey` or `sgMail.send`.
- Valid `SENDGRID_API_KEY` calls `sgMail.setApiKey(apiKey)` once, forwards `{ to, from, subject, text, html }` to `sgMail.send` (covering both single-string and array `to`), returns `true`, and does not call `console.error`.
- Rejected `sgMail.send` logs via `console.error("Error sending email via SendGrid:", error)` and returns `false` without throwing.

Additionally (optional scope from ticket), extend `apps/web/src/service/mailing/resend.adapter.test.ts` with the missing `RESEND_API_KEY` (`undefined` / `""`) throw case while keeping all three existing ICR-170 tests intact.

**AC3 — `contact-form-email.service.ts` success and error-return paths are unit-tested.**
Extend the existing `apps/web/src/service/contact-form-email.service.test.ts` (created in ICR-33 with three real-render HTML-escaping tests). Keep `./mailing.service` mocked and keep `@src/templates/template-engine` **unmocked** globally so all three ICR-33 escaping tests and the new happy-path test run the real `renderTemplate("contact-form", ...)`. Use `vi.resetModules()` + `vi.stubEnv("CONTACT_FORM_RECIPIENT_EMAIL", ...)` + dynamic `await import("./contact-form-email.service")` so module-scoped `RECIPIENT_EMAIL` is isolated per test. Cover:

- All three existing ICR-33 real-render tests (HTML escaping, `\n`/`\r\n` to `<br>`, `$` replacement patterns) preserved without weakening.
- Success path: reads `CONTACT_FORM_RECIPIENT_EMAIL` as `to`, builds `subject: "Nuevo mensaje de Contacto: <subject>"`, builds plain-text `text` containing `name`, `email`, `subject`, and `message`, renders real `contact-form` `html`, calls `sendEmail` once, returns `true`, and does not log to `console.error`.
- `sendEmail` resolving `false`: returns `false` without logging an exception.
- `sendEmail` rejecting: catches the error, logs `console.error("Error preparing contact form email:", error)`, and returns `false`.
- `renderTemplate` throwing (scoped to that single test with `vi.doMock("@src/templates/template-engine", ...)` and cleaned up with `vi.doUnmock` in `afterEach`): catches the error, logs `console.error("Error preparing contact form email:", error)`, never calls `sendEmail`, and returns `false`.

**AC4 — `pnpm type-check`, `pnpm lint`, and `pnpm test:local` pass.**
All three commands pass cleanly from the repo root (plus `pnpm build:local` per project local-checks config).

## 2. Files to add or change, and the tests

| File                                                      | Change                                                                                                                                                                                                                                 |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/service/mailing.service.test.ts`            | **Add** — adapter selection, invalid/missing provider throws, singleton reuse, and 3-tier `from` fallback tests (M1–M8).                                                                                                               |
| `apps/web/src/service/mailing/sendgrid.adapter.test.ts`   | **Add** — missing key throw, `setApiKey` + message-shape success, and error log + `false` return tests (SG1–SG3).                                                                                                                      |
| `apps/web/src/service/mailing/resend.adapter.test.ts`     | **Edit** — keep existing 3 ICR-170 tests; add missing/empty `RESEND_API_KEY` throw test (R4).                                                                                                                                          |
| `apps/web/src/service/contact-form-email.service.test.ts` | **Edit** — keep existing 3 ICR-33 real-render tests (CF1–CF3) under isolated dynamic imports; add recipient/payload happy path (CF4), `sendEmail` returns `false` (CF5), `sendEmail` rejects (CF6), and `renderTemplate` throws (CF7). |

No production files are added or modified.

### Test matrix and mutation teeth

Because this ticket adds unit tests to existing, working production code without changing production behaviour, every test below is expected to **pass on unmodified `main`**. Each test's teeth are defined by the production fault that turns it red (verified by the implementer via temporary mutations before reverting):

| ID      | File                                 | Behaviour tested                                                                                                                                                                            | Fails when (mutation tooth)                                         |
| ------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| M1      | `mailing.service.test.ts`            | `MAIL_PROVIDER="sendgrid"` selects SendGrid adapter and returns its boolean result (`true` and `false`)                                                                                     | `sendgrid` case delegates to Resend or ignores adapter return value |
| M2      | `mailing.service.test.ts`            | `MAIL_PROVIDER="resend"` selects Resend adapter and returns its boolean result (`true` and `false`)                                                                                         | `resend` case delegates to SendGrid or ignores adapter return value |
| M3      | `mailing.service.test.ts`            | Unset or empty `MAIL_PROVIDER` rejects with `"MAIL_PROVIDER is not defined in environment variables"` and constructs no adapter                                                             | Missing-provider guard removed or silently falls back               |
| M4      | `mailing.service.test.ts`            | Unknown `MAIL_PROVIDER` rejects with `"Invalid MAIL_PROVIDER: <val>. Must be 'sendgrid' or 'resend'"` and constructs no adapter                                                             | Default switch branch removed or swallows invalid provider          |
| M5      | `mailing.service.test.ts`            | Second `sendEmail` call reuses cached singleton adapter (factory called once even if `MAIL_PROVIDER` changes)                                                                               | `if (emailAdapter) return emailAdapter` removed                     |
| M6      | `mailing.service.test.ts`            | Explicit `emailContent.from` overrides `process.env.FROM_EMAIL` and `FROM_EMAIL` constant                                                                                                   | `emailContent.from ?? DEFAULT_FROM_EMAIL` inverted or overwritten   |
| M7      | `mailing.service.test.ts`            | `process.env.FROM_EMAIL` (at import time) is used when `emailContent.from` is omitted                                                                                                       | `process.env.FROM_EMAIL ?? FROM_EMAIL` ignores env var              |
| M8      | `mailing.service.test.ts`            | Exported `FROM_EMAIL` (`no-reply@notifications.idcredentor.org`) is used when both `emailContent.from` and `process.env.FROM_EMAIL` are unset                                               | Fallback constant removed or changed                                |
| SG1     | `sendgrid.adapter.test.ts`           | Unset or empty `SENDGRID_API_KEY` throws `"SENDGRID_API_KEY is not defined in environment variables"` without calling `setApiKey`/`send`                                                    | `if (!apiKey) throw` removed                                        |
| SG2     | `sendgrid.adapter.test.ts`           | Valid key calls `setApiKey(key)` and forwards `{ to, from, subject, text, html }` (string and array `to`) to `sgMail.send`, returning `true` with no `console.error`                        | `setApiKey` skipped, message fields dropped, or return value wrong  |
| SG3     | `sendgrid.adapter.test.ts`           | Rejected `sgMail.send` logs `console.error("Error sending email via SendGrid:", err)` and returns `false`                                                                                   | Catch block rethrows, skips `console.error`, or returns `true`      |
| R4      | `resend.adapter.test.ts`             | Unset or empty `RESEND_API_KEY` throws `"RESEND_API_KEY is not defined in environment variables"` without calling `new Resend(...)`                                                         | `if (!apiKey) throw` removed                                        |
| CF1–CF3 | `contact-form-email.service.test.ts` | Existing ICR-33 real-render tests: HTML escaping, `\n`/`\r\n` → `<br>`, literal `$` patterns                                                                                                | `renderTemplate` escaping or multiline handling regresses           |
| CF4     | `contact-form-email.service.test.ts` | Happy path passes `to: CONTACT_FORM_RECIPIENT_EMAIL`, `subject: "Nuevo mensaje de Contacto: <subject>"`, plain-text `text`, and real `contact-form` `html` to `sendEmail`, returning `true` | `to`, `subject`, `text`, or `html` wiring broken                    |
| CF5     | `contact-form-email.service.test.ts` | `sendEmail` resolving `false` makes `sendContactFormEmail` return `false` without `console.error`                                                                                           | Return value hard-coded `true`                                      |
| CF6     | `contact-form-email.service.test.ts` | `sendEmail` rejecting is caught, logged with `console.error("Error preparing contact form email:", err)`, and returns `false`                                                               | `try/catch` removed or `return false` changed                       |
| CF7     | `contact-form-email.service.test.ts` | `renderTemplate` throwing is caught, logged with `console.error("Error preparing contact form email:", err)`, skips `sendEmail`, and returns `false`                                        | Render exception uncaught or `sendEmail` still invoked              |

## Assumptions

1. **Preserve all three ICR-33 real-render tests in `contact-form-email.service.test.ts`.** `ICR-33` already landed on `main` (`29b05e8`) and created `contact-form-email.service.test.ts`; extending it without mocking `renderTemplate` globally keeps its HTML-escaping guarantees intact. Source: `apps/web/src/service/contact-form-email.service.test.ts` on `main` (`29b05e8`) and ticket implementation notes.
2. **Include the optional missing-`RESEND_API_KEY` throw test in `resend.adapter.test.ts`.** Explicitly invited in the ticket description and scope, takes one small test, and brings `resend.adapter.ts` to parity with `sendgrid.adapter.ts`. Source: ticket `## Scope` and `apps/web/src/service/mailing/resend.adapter.ts:4-9`.
3. **No changeset file is needed.** `ICR-105` is a `chore` test-only change with zero production code edits. Source: `docs/architecture/versioning.md` (`chore` / `test` → no changeset).
4. **No new Playwright E2E spec is warranted.** The change adds unit tests only and does not alter runtime behavior; staging also enforces `liveIntegrationPolicy: "no-POST"` for live email forms. Source: `CLAUDE.md` § Testing and `yoke.config.json` (`qa.env.staging.liveIntegrationPolicy`).

## Documents to update

None.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

This change preserves behaviour: it adds and extends Vitest unit tests only and makes zero edits to production code (`mailing.service.ts`, `sendgrid.adapter.ts`, `resend.adapter.ts`, and `contact-form-email.service.ts` remain byte-for-byte unchanged, preserving all adapter selection, `from` fallback, SendGrid/Resend transport, error logging, and contact-form rendering behaviour). The new tests pass on unmodified `main` by design; their teeth are verified by temporary mutation checks (reverted before commit).
