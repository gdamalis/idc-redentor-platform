# ICR-170 — The site's Resend sender reports a rejected send as a failure

- **Branch:** `fix/ICR-170-contact-form-notification-emails-that` · **Commit type:** `fix` · **Tier:** standard
- **Sensitive path:** `apps/web/src/service/**` (`risk.sensitivePaths`). No auth, data or deploy surface.
- **Model:** the admin app's fixed sender `apps/admin/src/service/mailing/resend.adapter.ts` and its
  tests `apps/admin/src/service/mailing/resend.adapter.test.ts`. Admin logs the whole provider error
  object; the site logs only `name` and `message` (AC1), so the admin file is a model, not a template.

## Why it is broken

`apps/web/src/service/mailing/resend.adapter.ts` awaits `resend.emails.send(...)` and returns `true`
unconditionally. Installed `resend` 6.5.2 does not reject on API-level failures: it resolves
`CreateEmailResponse = { data; error: null } | { data: null; error: ErrorResponse }`, with
`ErrorResponse = { message, statusCode, name }`. A rejected send (refused sender, validation, quota)
therefore counts as success, nothing is logged, and `contactFormAction.ts` never reaches its
`"Email sending failed"` branch. Chain: `handleContactFormSubmission` → `sendContactFormEmail`
(`contact-form-email.service.ts`) → `sendEmail` (`mailing.service.ts`, returns the adapter's boolean
unchanged) → `createResendAdapter().sendEmail`.

## 1. Reading of each acceptance criterion

1. **Provider answers with an error.** `sendEmail` destructures `{ error }` from the resolved value.
   When `error` is truthy it calls exactly
   `console.error("Error sending email via Resend:", { name: error.name, message: error.message })`
   and returns `false`. The raw error object, `statusCode`, `data`, and every field of the
   `EmailContent` (`to`, `from`, `subject`, `text`, `html`) stay out of the log.
2. **Provider answers with no error.** `{ data: { id }, error: null }` → returns `true`; nothing is
   logged.
3. **Provider call throws.** A rejected `send` (e.g. network failure) → returns `false` and logs, as
   today. The thrown branch is left as it is (see Assumptions A2).
4. **Contact form while the provider rejects.** Proven by a unit test of `handleContactFormSubmission`
   (lead decision: forcing a provider rejection on a deployed environment is not practical). The test
   mocks only the `resend` package (resolving `{ data: null, error }`) and the database save
   (`sendContactForm` → `{ success: true }`), and runs the real `contact-form-email.service`,
   `mailing.service` and the real adapter with `MAIL_PROVIDER=resend`. It asserts the action returns
   `{ success: true, messageKey: CONTACT_FORM_KEYS.SUCCESS_MESSAGE }` and that `console.error` was
   called with `"Email sending failed"`. Because the real sender is in the chain, this test fails on
   the old code, which is the proof the criterion needs.
5. **Unit tests beside the admin app's.** `apps/web/src/service/mailing/resend.adapter.test.ts`, same
   structure as the admin test (`vi.mock("resend")` with a real `function` constructor,
   `vi.stubEnv("RESEND_API_KEY")`, dynamic import per test), covering success, resolved error and
   thrown cases.

## 2. Files and tests

### Changed

| File                                                                      | Change                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/service/mailing/resend.adapter.ts`                          | Capture `{ error }` from `send`; on `error` log `{ name, message }` and return `false`; else `true`. Short comment on why (`send` resolves, never rejects, on API errors), as in admin. Drop the trailing-whitespace line after `const apiKey` and the trailing blank line at EOF (the only stray whitespace in the file). The `catch` branch is unchanged. |
| `apps/web/src/components/features/contact-form/contactFormAction.test.ts` | Add a `describe` for the email-failure branch (AC4), below the existing validation tests.                                                                                                                                                                                                                                                                   |
| `docs/architecture/forms-and-email.md`                                    | See Documents to update.                                                                                                                                                                                                                                                                                                                                    |

### Added

| File                                                  | Purpose                                                                          |
| ----------------------------------------------------- | -------------------------------------------------------------------------------- |
| `apps/web/src/service/mailing/resend.adapter.test.ts` | Adapter unit tests (AC1, AC2, AC3, AC5).                                         |
| `.changeset/icr-170-web-resend-send-error.md`         | `"@idcr/web": patch` (a `fix` earns a patch, `docs/architecture/versioning.md`). |

### Tests, each with how it fails on the old code

`resend.adapter.test.ts` (mocks: `const send = vi.fn()`, `ResendMock = vi.fn(function Resend() { return { emails: { send } }; })`,
`vi.mock("resend", () => ({ Resend: ResendMock }))`; `beforeEach` clears mocks and stubs
`RESEND_API_KEY`; `afterEach` unstubs envs and restores the `console.error` spy). Fixture content uses
distinctive values (`to: "visitor-recipient@example.org"`, `from: "sender@example.org"`, subject,
text and html containing a unique marker such as `"SECRET-BODY-MARKER"`).

| Test              | Asserts                                                                                                                                                                                                                                                                                                                                                                                                       | On old code                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| T1 resolved error | `send` resolves `{ data: null, error: { name: "validation_error", message: "Invalid from address", statusCode: 422 } }` → result `false`; `console.error` called exactly once with `("Error sending email via Resend:", { name: "validation_error", message: "Invalid from address" })`; the JSON of every logged argument contains none of the fixture's `to`, `from`, subject, text, html, nor `statusCode` | **Fails**: returns `true`, `console.error` never called |
| T2 success        | `send` resolves `{ data: { id: "email-1" }, error: null }` → `true`; `console.error` not called; `send` called once with `{ to, from, subject, text, html }` of the fixture                                                                                                                                                                                                                                   | Passes (guard for AC2)                                  |
| T3 thrown         | `send` rejects `new Error("network blip")` → `false`; `console.error` called                                                                                                                                                                                                                                                                                                                                  | Passes (guard for AC3)                                  |

`contactFormAction.test.ts`, new `describe("handleContactFormSubmission — email notification fails")`:
module-level `vi.mock("@src/service/contact.service", ...)` (save resolves `{ success: true }`) and
`vi.mock("resend", ...)` with the same `function`-constructor mock; `beforeEach` stubs
`MAIL_PROVIDER=resend` and `RESEND_API_KEY`; `afterEach` unstubs and restores spies. These mocks do not
affect the two existing validation tests, which return before any service is called.

| Test                | Asserts                                                                                                                                                                                                                                                                             | On old code                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| T4 provider rejects | `send` resolves `{ data: null, error: {...} }`; a full valid form → result equals `{ success: true, messageKey: CONTACT_FORM_KEYS.SUCCESS_MESSAGE }`; `console.error` was called with `"Email sending failed"`; no `console.error` argument contains the visitor's email or message | **Fails**: the sender returns `true`, so `"Email sending failed"` is never logged |

The adapter instance is cached at module level in `mailing.service.ts`; T4 is the only test in the
file that reaches it, and the shared `send` mock keeps any cached instance valid.

## Assumptions

- **A1 — log shape (lead decision, from AC1).** Only the provider's `name` and `message` are logged,
  as an object `{ name, message }` after the fixed prefix `"Error sending email via Resend:"`.
  `statusCode` is not logged: AC1 names only name and message. The provider's `message` is logged
  verbatim; the sender does not scrub provider text. "No address" in AC1 is read as: none of the
  addresses or content the site passed to the provider reach the log. Source: AC1; lead planning
  decision 1.
- **A2 — thrown branch unchanged (ruling between two readings).** The brief allowed narrowing the
  `catch` log to `name`/`message` as well. Ruling: keep it as today. AC3 says "as today", the ticket's
  scope is the resolved-error case, and a thrown network error carries no recipient or body (the
  request content is not part of `fetch`'s rejection); keeping the full error preserves the stack and
  `cause` that make a network failure debuggable. Source: AC3, ticket Scope ("In: the site's email
  sender"), brief "keep scope minimal".
- **A3 — AC4 proof is a unit test with the real sender in the chain (lead decision 2).** Mocking only
  `resend` and the database save, rather than mocking `sendContactFormEmail` to return `false`, makes
  the test fail on the old code and exercise the full path the criterion describes. Source: lead
  planning decision 2; ticket risk hint (QA depth chore: unit tests and local checks, no browser).
- **A4 — no SendGrid change.** `sendgrid.adapter.ts` is out of scope (ticket Scope / out of scope).
- **A5 — changeset.** A `fix` to `@idcr/web` gets a `patch` changeset by hand. Source:
  `docs/architecture/versioning.md` bump table and "author the changeset by hand".
- **A6 — lessons file.** `paths.lessons` is `tasks/lessons.md` (single file, gitignored), so the lesson
  is appended there and is not committed. Source: `yoke.config.json` `paths.lessons`, canon rule 15.

## Documents to update

- `docs/architecture/forms-and-email.md`, section "Email adapter (transactional)": add to the adapter
  bullet that the Resend client resolves API-level failures as `{ error }` instead of rejecting, so the
  Resend adapter checks `error` and returns `false`, logging only the provider error's `name` and
  `message` (never addresses or content). Bump `Last reviewed` to the merge date.

## Production steps

### At release time

None.

### Not at release time

None.
