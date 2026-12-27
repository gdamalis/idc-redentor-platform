# ICR-271: Update the email library's HTTP client

Moves two transitive packages behind `@sendgrid/mail` to patched versions and adds one test. No app
code changes. Plan:
[`ICR-271-update-the-email-library-s.plan.md`](./ICR-271-update-the-email-library-s.plan.md).

## Acceptance criteria, as read

1. **Lockfile floors.** Every `axios` entry in `pnpm-lock.yaml` is at least 1.22.0 and every
   `follow-redirects` entry at least 1.16.2, in both apps, development packages included.
2. **The mail adapter tests and the four local checks pass** on the branch's final commit. The mail
   adapter tests are everything under `apps/web/src/service/mailing`, the new one included.
3. **The mail provider is recorded.** Met by the ticket comment of 2026-12-27: `MAIL_PROVIDER` is
   `resend` for Preview, staging and production, which share one variable.
4. **The 17 alerts are closed**, provable only after the merge. `axios`: 207-212, 215-217, 223, 261,
   262, 307, 308. `follow-redirects`: 229, 230, 273. The highest patched versions they ask for are
   1.22.0 (308) and 1.16.2 (273).

**The Summary's staging email is not used as proof.** Staging sends through Resend, so that email would
never touch the changed packages, and QA policy forbids real email from automated runs. The proof is
the new test below, which sends through the real SendGrid packages to a local server.

## Versions

| Package            | Override now | Override after | Locked now | Locked after |
| ------------------ | ------------ | -------------- | ---------- | ------------ |
| `axios`            | `^1.18.1`    | `^1.22.0`      | 1.18.1     | 1.23.0       |
| `follow-redirects` | `^1.16.0`    | `^1.16.2`      | 1.16.0     | 1.16.3       |

- The ranges state the security floor, the lowest version that clears every alert. The lockfile takes
  the newest release each range allows, which is what a plain re-lock gives.
- The `axios` override is still needed: `@sendgrid/client` 8.1.6 is the latest and accepts `^1.12.0`.
- The lockfile is re-locked from the base, as in ICR-270. A trial re-lock moved only these two and
  removed `proxy-from-env` 2.1.0, which `axios` no longer uses. `proxy-from-env` 1.1.0, `form-data`
  and `https-proxy-agent` did not move.

## Files and tests

- `package.json`: the two override ranges.
- `pnpm-lock.yaml`: re-locked.
- `apps/web/src/service/mailing/sendgrid.transport.test.ts` (new).

**The new test is worth adding.** The existing tests mock `@sendgrid/mail`, so they pass whatever
`axios` does. This one runs the real adapter, `@sendgrid/mail`, `@sendgrid/client`, `axios` and
`follow-redirects` against a `node:http` server on 127.0.0.1, with a made-up key:

- On a 202, `sendEmail` returns `true`, and the server got one `POST /v3/mail/send` with the bearer
  key, a JSON content type, and the recipient, sender, subject, text and HTML.
- On a 401, `sendEmail` returns `false` and logs an error with `code: 401`.

It guards behaviour that must not change, so it passes on the old versions too. A prototype passed on
`axios` 1.18.1 and 1.23.0. The red proof for this ticket is the AC1 command in the plan, which finds
the old versions on the base.

## Assumptions

- `axios` 1.23.0, released 2026-12-21, is accepted over 1.22.0. Source: its release notes list no
  change to how a plain JSON POST is sent, and the prototype passed on it.
- Development's `MAIL_PROVIDER` is not needed. Source: AC3 names staging and production only.
- No changeset. Source: `docs/architecture/versioning.md`, `chore` row.
- Removing the SendGrid adapter is out of scope. Source: the ticket's approach, which makes it a
  separate decision.
- The change is treated as sensitive. Source: `risk.sensitivePaths` covers `package.json`,
  `pnpm-lock.yaml` and `apps/web/src/service/**`.

## Documents to update

None. `docs/product/privacy-policy.md` says `SENDGRID_API_KEY` is set in no Vercel environment, but
the runner's name-only listing on 2026-12-27 shows it in all of them. This change did not cause that,
so it goes to the owner as an observation.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

This change preserves behaviour: the request the SendGrid adapter sends, and its `true` or `false`
result, must not change.
