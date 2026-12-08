# ICR-170 — implementation plan

Spec: `tasks/specs/ICR-170-web-resend-send-error.md`. Worktree `.claude/worktrees/ICR-170`, branch
`fix/ICR-170-contact-form-notification-emails-that`. Targeted test command:
`pnpm --filter @idcr/web test` (single run; never `test:watch`).

## Checkpoint 1 — adapter tests first (red)

- Add `apps/web/src/service/mailing/resend.adapter.test.ts` with T1 (resolved error, exact log args,
  no fixture address/content/`statusCode` in any logged argument), T2 (success, no log, `send` called
  with the fixture), T3 (thrown, `false`, logged). Mock setup mirrors
  `apps/admin/src/service/mailing/resend.adapter.test.ts`; restore the `console.error` spy in
  `afterEach`.
- Verify: `pnpm --filter @idcr/web test -- src/service/mailing/resend.adapter.test.ts` → T1 **fails**
  (result `true`, no log), T2 and T3 pass. Record the red output for the red proof.
- No commit yet (the red test is committed with the fix in Checkpoint 2).

## Checkpoint 2 — fix the adapter (green)

- `apps/web/src/service/mailing/resend.adapter.ts`: `const { error } = await resend.emails.send(...)`;
  `if (error) { console.error("Error sending email via Resend:", { name: error.name, message: error.message }); return false; }`;
  `return true`. Add the short why-comment (send resolves, never rejects, on API errors). Leave the
  `catch` branch as is. Remove the trailing-whitespace line and the extra blank line at EOF.
- Verify: the adapter test file passes (T1–T3); `pnpm --filter @idcr/web type-check`.
- Commit: `fix(ICR-170): report rejected Resend sends as failures in the site's sender`

## Checkpoint 3 — contact form keeps success and logs the failure (AC4)

- `apps/web/src/components/features/contact-form/contactFormAction.test.ts`: add module-level
  `vi.mock("@src/service/contact.service", ...)` (save resolves `{ success: true }`) and
  `vi.mock("resend", ...)` (shared `send` mock, `function` constructor); new `describe` with T4:
  `vi.stubEnv("MAIL_PROVIDER", "resend")`, `vi.stubEnv("RESEND_API_KEY", "test-api-key")`, `send`
  resolves `{ data: null, error: { name, message, statusCode } }`, submit a valid form with all four
  fields → `{ success: true, messageKey: CONTACT_FORM_KEYS.SUCCESS_MESSAGE }`, `console.error` called
  with `"Email sending failed"`, and no `console.error` argument contains the visitor's email or
  message. `afterEach`: `vi.unstubAllEnvs()`, `vi.restoreAllMocks()` for the spy.
- Verify: whole file passes, including the two existing validation tests. Red proof: run T4 against
  the old adapter (`git stash` the adapter change only, or `git show HEAD~1:<adapter>` into place
  temporarily) → T4 fails because `"Email sending failed"` is never logged; restore the fix.
- Commit: `test(ICR-170): prove the contact form logs a rejected notification and still succeeds`

## Checkpoint 4 — documents, changeset, lessons (before the first gate)

- `docs/architecture/forms-and-email.md` § "Email adapter (transactional)": extend the adapter bullet:
  the Resend client resolves API-level failures as `{ error }` rather than rejecting, so the Resend
  adapter checks `error`, logs only its `name` and `message` (never addresses or content) and returns
  `false`. Bump `Last reviewed` to today's date.
- Add `.changeset/icr-170-web-resend-send-error.md`:

  ```md
  ---
  "@idcr/web": patch
  ---

  Report a contact-form notification the email provider rejects as a failed send, and log the
  provider's error name and message.
  ```

- Append to `tasks/lessons.md` (gitignored, not committed): `ICR-170 — resend.emails.send() resolves
{ error } on API failures; check it. When a fix lands in one app's copy of shared code, file or fix
the twin in the other app.`
- Verify: `pnpm format:check` on the touched files.
- Commit: `docs(ICR-170): document the Resend error check and add the web changeset`

## Checkpoint 5 — full verification

- `pnpm type-check`, `pnpm lint`, `pnpm test:local` (the configured `commands.test`), `pnpm build:local`.
- End-to-end tests: none apply. AC4 is proven by T4 (lead decision); staging must not submit the
  contact form (`qa.env.staging.liveIntegrationNote`: Resend is presumed live there). QA depth from
  the ticket's risk hint is chore: unit tests and local checks, no browser.
- Evidence per criterion: AC1 → T1; AC2 → T2; AC3 → T3; AC4 → T4; AC5 → the new
  `apps/web/src/service/mailing/resend.adapter.test.ts`, beside the admin app's equivalent.
- No commit unless verification forces a fix (then `fix(ICR-170): …` describing it).
