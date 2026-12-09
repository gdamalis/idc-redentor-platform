# Owner brief

The owner's standing answers, the rulings agents made on the owner's behalf, and lessons from
autonomous runs. Every agent role reads this file before it starts. Entries are dated and kept
short. New entries are collected in the run's pending brief and moved here in one docs pull
request at the end of a run.

## Standing answers

_None yet._

## Rulings made on the owner's behalf

- 2026-12-08 ICR-170: **Thrown send errors keep their current full log** (picked between two
  readings). When the email provider call throws (for example a network failure), the website
  keeps logging the full error, as it did before. Only the provider's error answer is narrowed to
  its name and message. Criterion 3 says "as today", a network error carries neither the
  recipient nor the message, and the full error keeps the stack and cause needed to debug it.
  Cites the ticket's criterion 3 and `apps/web/src/service/mailing/resend.adapter.ts`.

## Lessons

_None yet._

**Last reviewed:** 2026-12-09
