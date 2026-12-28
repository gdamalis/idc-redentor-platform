# ICR-277: Plan

Spec: [`ICR-277-remove-the-unused-sendgrid-email.md`](./ICR-277-remove-the-unused-sendgrid-email.md).
Run everything from the worktree root.

Checkpoints 1 and 2 touch separate files and are **independent**: they can be worked on at the same
time, but commit one after the other, because they share one git index. Checkpoint 3 needs both.

## Checkpoint 1: code and packages

- **Files:** the "Code and packages" table in the spec.
- **Steps:**
  1. Rework `mailing.service.test.ts` as the spec's Tests table says, and run it. Only the `sendgrid`
     and `mailgun` cases may fail.
  2. In `mailing.service.ts`, drop the SendGrid import and case, and make the wrong-value message
     `Invalid MAIL_PROVIDER: ${provider}. Must be 'resend'`. Delete the three `sendgrid.*` files.
  3. Update `environment.d.ts` and `apps/web/.env.example`. In the example file, say that `resend` is the
     only accepted value and that `RESEND_API_KEY` also serves the newsletter.
  4. Remove `@sendgrid/mail` from `apps/web/package.json`, and `axios` and `form-data@>=4` from the root
     `pnpm.overrides`. Keep `follow-redirects` and `form-data@<3`.
  5. Run `pnpm install --lockfile-only`, then `pnpm install --frozen-lockfile`.
- **Verify:**
  - `pnpm --filter @idcr/web exec vitest run src/service src/components/features/contact-form` passes.
  - AC1: this prints nothing; on the base it lists the packages.

    ```sh
    grep -nE "@sendgrid/|(^|[ '])axios(@|:)" pnpm-lock.yaml
    ```

  - Nothing else moved: `git diff 8071d94 -- pnpm-lock.yaml` shows only the movements in the spec.
  - `pnpm why -r follow-redirects` and `pnpm why -r form-data` still show `mongodb-memory-server-core` and
    `firebase-admin` as the parents.

- **Commit:** `chore(ICR-277): remove the unused sendgrid adapter and packages`

## Checkpoint 2: documents (independent of checkpoint 1)

- **Files and changes:**

| File                                                 | Change                                                                                                                                                                                                              |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLAUDE.md`                                          | Line 124: Resend is the only adapter. Line 196: `resend` is the only accepted value. Delete the "Conditionally required" section: `RESEND_API_KEY` is already in the required table. Line 301: "the Resend adapter" |
| `README.md`                                          | Line 27: "MongoDB, Resend, and …"                                                                                                                                                                                   |
| `apps/admin/.env.example`                            | Line 70: the app declares no `MAIL_PROVIDER`                                                                                                                                                                        |
| `yoke.config.json`                                   | Line 132: "Resend is presumed LIVE"; the no-submit rule stays word for word                                                                                                                                         |
| `docs/architecture/admin-auth.md`                    | Line 408: "no `MAIL_PROVIDER` switch", without the SendGrid clause                                                                                                                                                  |
| `docs/architecture/agent-harness.md`                 | Line 324: "Resend is presumed LIVE"                                                                                                                                                                                 |
| `docs/architecture/architecture.md`                  | Line 46: `mailing/resend.adapter.ts`                                                                                                                                                                                |
| `docs/architecture/code-patterns-and-conventions.md` | Lines 398-400: drop the `sendgrid` case from the snippet. Line 492: `MAIL_PROVIDER: 'resend'`                                                                                                                       |
| `docs/architecture/forms-and-email.md`               | Lines 7, 114, 118, 120, 141 and 144: one adapter, one accepted value, one key; `sendgrid` now throws like any unknown value. Keep the note on how to add a provider. Update "Last reviewed"                         |
| `docs/product/privacy-policy.md`                     | The two texts below                                                                                                                                                                                                 |

- **Privacy notes**, replacing the text from "Only these five are named" up to "## Maintenance triggers":

  ```md
  **Only these five are named, deliberately.** SendGrid and Mailchimp were once in the codebase. No code
  uses either any more, and both are left out of the policy on purpose:

  - **SendGrid** — the former alternate transactional-email provider. Its adapter, its package and its
    `SENDGRID_API_KEY` entries in Vercel were **removed in ICR-277**. The only email provider is Resend.
  - **Mailchimp** — the legacy newsletter integration. No code path reads it any more. ICR-110 removed the
    dependency and the `MAILCHIMP_*` declarations from the repository, but not the variables set in Vercel.
    Removing those unused variables and closing the account is tracked in **ICR-156**.

  Naming either in the policy would disclose a data flow that **does not occur** — the same category of
  false statement this document exists to remove. If another email provider is ever added, the policy must
  name it **before** its key is set.
  ```

  The maintenance trigger becomes: "The mail provider changes away from **Resend**, or another provider is
  added."

- No changeset (see the spec). Record a lesson only if the work teaches one; otherwise report
  `nothing learned`.
- **Verify:** `pnpm exec prettier --check` on the changed files passes, and `yoke.config.json` still parses.
- **Commit:** `docs(ICR-277): drop sendgrid from the current documents`

## Checkpoint 3: full checks (after 1 and 2)

- **Files:** none, unless a check finds a problem.
- **Verify:**
  - AC2: the command below finds only the `.husky/pre-commit` pattern, the spelling word, the rejection
    test and the removal note in the privacy policy.

    ```sh
    git grep -niE 'sendgrid' -- . ':!tasks/specs'
    ```

  - AC4, first group. These three share no build output, so run them **side by side**:
    - `pnpm type-check`
    - `pnpm lint`
    - `pnpm test:local`
  - AC4, second group, **after** the first has finished: `pnpm build:local`. It writes
    `.next/types`, which the type check reads. It needs Docker.
  - If a test fails only in the side-by-side run, run `pnpm test:local` again alone and report both
    results.
  - End-to-end: no new browser test, since no user flow changes. QA opens the contact page on the
    website preview, in both languages, and does not submit the form.

- **Commit:** none, or a `fix` to the checkpoint the problem belongs to.

## After the merge: the runner

1. **AC5:** once `https://staging.idcredentor.org` serves the merged commit, open the contact page in
   Spanish and English. The form renders and there is no error. Do not submit it.
2. **Provider check:** each line must print `resend`. The command shows only this one variable and
   writes no file. It was read from the CLI help, not tried.

   ```sh
   for e in development preview staging production; do
     env -u MAIL_PROVIDER vercel env run -e "$e" --project idc-redentor-web --scope divine-lab \
       -- printenv MAIL_PROVIDER
   done
   ```

3. **Delete the key:** remove both `SENDGRID_API_KEY` entries from `idc-redentor-web`. Yoke will hold the
   command; ask the owner to type `approve`, then run it again unchanged.
4. **AC6 and AC7:** both listings show no `SENDGRID_API_KEY`, which also makes the SendGrid privacy note
   true. Before the deletion, on 2026-12-28, the first showed two entries and the second none. The
   Mailchimp note is corrected in round 2 (see the spec).

   ```sh
   vercel env ls --project idc-redentor-web --scope divine-lab
   vercel env ls --project idc-redentor-admin --scope divine-lab
   ```

5. **Final report:** list the two owner steps from the spec.

## If `main` moves before the merge

If it changed `package.json` or `pnpm-lock.yaml`, take its lockfile whole, repeat steps 4 and 5 of
checkpoint 1 with the new `main` commit in place of `8071d94`, then repeat checkpoint 3 and the reviews.
Do not merge the lockfile by hand.
