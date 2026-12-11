# ICR-245: Erase script misses visitor IDs typed in upper case

Ticket: https://linear.app/divinelab/issue/ICR-245 (Bug, `fix`). Planned tier: standard.

`isVisitorUuid` accepts any letter case (`/i`), but `eraseByRequest` then uses the id exactly as typed
in the likes `$or` filter and the `$pull`. Stored ids come from `crypto.randomUUID()`, which is always
lower case, so an upper-case id matches nothing and the dry run reports `0 matched` with no warning.

## Acceptance criteria reading

1. **Any letter case matches.** Inside `eraseByRequest`, the visitor id is trimmed and lower-cased
   before validation, and that normalized value is the one used in the `find` filter
   (`visitors` and `visitorLikedAt.id`) and in the `$pull` of both arrays. The fix lives in the
   service, not the CLI, so every caller is covered: the `erase` command and the staging `prove`
   command in `apps/web/scripts/data-retention.ts`. This mirrors `normalizeEmail`.
2. **A unit test fails on the old code.** A new case in `erase.test.ts` passes `UUID.toUpperCase()`
   with `apply: true` and asserts the `find` filter and the `updateMany` filter and `$pull` all
   receive the lower-case `UUID`. On the old code they receive the upper-case string, so it fails.
3. **The runbook says any case works.** One sentence in the erase runbook of
   `docs/architecture/data-retention.md` (step 2, where the id is collected).

## Files to add or change, and tests

| File                                           | Change                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/service/retention/erase.ts`      | Add `normalizeVisitorId(raw)`: `raw.trim().toLowerCase()`, throws `"visitor id must be a UUID"` when the result fails `isVisitorUuid`. In `eraseByRequest`, replace the inline check with `const normalizedVisitorId = visitorId ? normalizeVisitorId(visitorId) : undefined;` and use `normalizedVisitorId` in the `if`, the filter and the `$pull`. Export it beside `normalizeEmail`. |
| `.changeset/icr-245-erase-visitor-id-case.md`  | New: `"@idcr/web": patch` (a `fix`, per `docs/architecture/versioning.md`).                                                                                                                                                                                                                                                                                                              |
| `apps/web/src/service/retention/erase.test.ts` | New `eraseByRequest` case: "matches a visitor id typed in upper or mixed case" (see below). New `normalizeVisitorId` describe: trims and lower-cases; throws on a non-uuid.                                                                                                                                                                                                              |

**Test and how it fails on the old code.** `fakeDb({ likes: [{ _id: 2, slug: "post-1" }] })`, call
`eraseByRequest(db, { visitorId: UUID.toUpperCase(), apply: true })`; expect `likesFind` called with
`{ $or: [{ visitors: UUID }, { "visitorLikedAt.id": UUID }] }` (first argument) and `updateMany` called
with that filter and `{ $pull: { visitors: UUID, visitorLikedAt: { id: UUID } } }`. Old code passes the
upper-case string through, so both `toHaveBeenCalledWith` assertions fail. The `normalizeVisitorId`
tests fail on the old code because the export does not exist. The existing "rejects a visitor id that
is not a uuid" case must still pass.

## Assumptions

- **Trim as well as lower-case.** The ticket asks only for lower case; a pasted cookie value often
  carries a stray space, and `normalizeEmail` already trims. Trimming happens before validation, so a
  padded but valid id is accepted rather than refused. Source: the ticket's Approach ("lower-case the
  visitor ID after validation"), the scout brief, and `normalizeEmail` in the same file. No stored id
  can contain spaces, so this cannot widen what is erased.
- **No CLI change.** `apps/web/scripts/data-retention.ts` passes the flag straight to
  `eraseByRequest`; normalizing in the service covers it and `prove`. Source: the scout brief.

## Documents to update

- `docs/architecture/data-retention.md`, section "Erase on request (runbook)", step 2: add that the
  `_visitor_id` value may be given in any letter case and with surrounding spaces; the script matches
  it against the stored lower-case id.

## Production steps

### At release time

None.

### Not at release time

None. The erase script is run by hand when a request arrives; the next run uses the fixed code.
