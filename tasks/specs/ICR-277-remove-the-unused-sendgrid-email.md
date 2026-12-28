# ICR-277: Remove the unused SendGrid email provider

Deletes the SendGrid adapter, its package, its two root overrides and every current mention of it as
an option. Resend stays as it is. The key in Vercel was deleted after round 1 merged. Round 2 corrects one
privacy note. Plan:
[`ICR-277-remove-the-unused-sendgrid-email.plan.md`](./ICR-277-remove-the-unused-sendgrid-email.plan.md).

## Acceptance criteria, as read

1. **Lockfile.** `pnpm-lock.yaml` has no `@sendgrid/*` entry and no `axios` entry. `gaxios`, Google's
   own client, is a different package and stays, so the check must not match on the bare word `axios`.
2. **No source file, example settings file or current document presents SendGrid as available.** A
   sentence saying it was removed is allowed. So are the secret pattern in `.husky/pre-commit` and
   the test that proves `sendgrid` is rejected. `tasks/specs/**` is a historical record and is not
   edited.
3. **Provider choice.** With `resend`, email goes out as before. With `MAIL_PROVIDER` unset, empty,
   `sendgrid` or any other value, `sendEmail` rejects with an error that names the variable. For a wrong
   value the error also names that value and the only accepted one:
   `Invalid MAIL_PROVIDER: sendgrid. Must be 'resend'`.
4. **Local checks.** `pnpm type-check`, `pnpm lint`, `pnpm test:local` and `pnpm build:local` pass on
   the final commit.
5. **Contact page on staging.** Verified after the merge, once staging serves the merged commit: the
   page loads and the form renders, in both languages. The form is not submitted.
6. **No key in Vercel.** Verified after the merge, once the runner has deleted the two entries:
   `vercel env ls` shows no `SENDGRID_API_KEY` in `idc-redentor-web` or `idc-redentor-admin`.
7. **Privacy notes.** The maintainer notes match what is really set in Vercel, for Mailchimp as well as
   SendGrid. The SendGrid note is confirmed together with criterion 6; the Mailchimp note is corrected in
   round 2.

## Files

**Code and packages**

| File                                                      | Change                                                                  |
| --------------------------------------------------------- | ----------------------------------------------------------------------- |
| `apps/web/src/service/mailing/sendgrid.adapter.ts`        | delete                                                                  |
| `apps/web/src/service/mailing/sendgrid.adapter.test.ts`   | delete                                                                  |
| `apps/web/src/service/mailing/sendgrid.transport.test.ts` | delete                                                                  |
| `apps/web/src/service/mailing.service.ts`                 | drop the import and the `sendgrid` case; new wrong-value message        |
| `apps/web/src/service/mailing.service.test.ts`            | see Tests                                                               |
| `apps/web/src/types/environment.d.ts`                     | `MAIL_PROVIDER: "resend"`; drop `SENDGRID_API_KEY`                      |
| `apps/web/.env.example`                                   | drop the key, the `sendgrid` option and the "whichever you use" comment |
| `apps/web/package.json`                                   | drop `@sendgrid/mail`                                                   |
| `package.json`                                            | drop the `axios` and `form-data@>=4` overrides                          |
| `pnpm-lock.yaml`                                          | re-locked                                                               |

The `switch` in `getEmailAdapter` stays, with one case. It is the documented place to add a provider.

**Expected lockfile movements**, from a scratch re-lock of base `8071d94`. A second re-lock changed
nothing.

- Removed: `@sendgrid/client`, `@sendgrid/helpers`, `@sendgrid/mail`, `axios` 1.23.0, `deepmerge` 4.3.1,
  `form-data` 4.0.6, and the two overrides.
- Now marked `optional`: `asynckit`, `combined-stream`, `delayed-stream`, `mime-db` 1.52.0 and
  `mime-types` 2.1.35. Their versions do not change.
- Unchanged: `follow-redirects` 1.16.3 and `form-data` 2.5.6, with their overrides.

Any other movement is a defect.

## Tests

All in `mailing.service.test.ts`, with the SendGrid mocks removed.

| Case                                                           | On the old code                            |
| -------------------------------------------------------------- | ------------------------------------------ |
| Rejects `sendgrid` with the new message, building no adapter   | fails: the SendGrid adapter is chosen      |
| Rejects `mailgun` with the new message, building no adapter    | fails: the message still offers `sendgrid` |
| Rejects when unset, and when empty                             | passes: guards behaviour that must stay    |
| Selects Resend and passes on its `true` or `false`             | passes: guards behaviour that must stay    |
| Keeps the first adapter when the variable changes to `mailgun` | passes; fails if the caching is removed    |
| Uses `FROM_EMAIL` from the environment, now through Resend     | passes: guards behaviour that must stay    |

The case that selected SendGrid is deleted with its subject. `resend.adapter.test.ts` and
`contactFormAction.test.ts`, which run the real service and Resend adapter over a mocked `resend`
package, stay unchanged and cover the rest of criterion 3. No browser test is added: no user flow
changes.

## Assumptions

- A wrong provider still does not show the visitor an error: the contact form saves the message, logs
  the failure and reports success. Source: `contact-form-email.service.ts`,
  `contactFormAction.ts`, and the ticket, which puts the contact form out of scope.
- The published privacy policy does not change, so nothing is republished. Source: its text names five
  processors and never named SendGrid; only the maintainer notes change.
- The word `sendgrid` stays in the `.vscode/settings.json` spelling list. Source: it offers no provider,
  and the kept secret guard and the privacy notes still use the word.
- No changeset. Source: `docs/architecture/versioning.md`, `chore` row.
- The change is treated as sensitive. Source: `risk.sensitivePaths` covers `package.json`,
  `pnpm-lock.yaml`, `apps/web/src/service/**` and `yoke.config.json`.
- The owner has already approved the Vercel deletion. Source: the ticket records the decision of
  2026-12-28. Yoke's own hold on the command still applies.

## Documents to update

- `CLAUDE.md`, `README.md`
- `apps/admin/.env.example` (a comment), `yoke.config.json` (`liveIntegrationNote`)
- `docs/architecture/`: `admin-auth.md`, `agent-harness.md`, `architecture.md`,
  `code-patterns-and-conventions.md`, `forms-and-email.md`
- `docs/product/privacy-policy.md` (maintainer notes and maintenance trigger)

## After the merge, in this run

Done by the runner, not the implementer. It is neither a release step nor a new ticket, and it need not
wait for a production release: the code now in production builds the SendGrid adapter only when
`MAIL_PROVIDER` is `sendgrid`.

1. Confirm that `MAIL_PROVIDER` is `resend` in Development, Preview, staging and Production of
   `idc-redentor-web`, without printing or saving any other value. If one is not, delete nothing and
   report it.
2. Delete both `SENDGRID_API_KEY` entries from `idc-redentor-web`: Development, and Preview +
   Production + staging. Yoke holds this command until the owner types `approve` in the session.
3. Check criteria 5, 6 and 7.

**Owner steps, for the final report only:** revoke the key inside the SendGrid account, since deleting it
from Vercel does not switch it off; and remove the `SENDGRID_API_KEY` line from local `.env.local` files.

## Round 2

Round 1 merged as `2f576b1` (PR #221). Both `SENDGRID_API_KEY` entries were then deleted from Vercel, with
the owner's approval, and `vercel env ls` shows none in either project.

The privacy notes still said that ICR-110 had removed the `MAILCHIMP_*` environment variables. It removed
only their declarations in the repository; four are still set in Vercel. The product judge ruled that
criterion 7 covers this note too, so round 2 corrects it.

- **Files:** `docs/product/privacy-policy.md` (maintainer notes only), this spec and its plan.
- **Not changed:** code, packages, tests and settings.
- **Out of scope:** the `MAILCHIMP_*` entries in Vercel. ICR-156 removes them.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

This declaration covers round 2 only: it changes documents and nothing else, so the behaviour of the website
and the admin app must not change. Round 1 did change behaviour, and its tests were proven to fail on the
old code (redproof record `c1edd64a4e07589ce1094b857d5c1cda`, pass, at `094c31f`).
