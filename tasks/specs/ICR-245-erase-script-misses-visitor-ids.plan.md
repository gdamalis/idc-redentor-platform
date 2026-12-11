# ICR-245 Implementation Plan

Spec: `tasks/specs/ICR-245-erase-script-misses-visitor-ids.md`. One checkpoint, then the standard gates.

## Checkpoint 1: Normalize the visitor id in eraseByRequest, test it, document it (AC 1, 2, 3)

**Files touched**

- `apps/web/src/service/retention/erase.test.ts` (write first, see it fail)
- `apps/web/src/service/retention/erase.ts`
- `docs/architecture/data-retention.md` (erase runbook, step 2)
- `.changeset/icr-245-erase-visitor-id-case.md` (`"@idcr/web": patch`)

**Steps**

1. Add the upper-case regression case and the `normalizeVisitorId` tests to `erase.test.ts`.
   Run `pnpm --filter @idcr/web exec vitest run src/service/retention/erase.test.ts` and confirm the new
   cases fail (red proof) while the old ones pass.
2. Add `normalizeVisitorId` to `erase.ts` and use the normalized id in the likes filter and `$pull`.
3. Add the runbook sentence to `docs/architecture/data-retention.md` and the patch changeset
   (both before the first gate).

**Verification**

- The same single-file vitest run is green, including the existing
  "rejects a visitor id that is not a uuid" case.
- `pnpm type-check`, `pnpm lint`, `pnpm test:local` pass.

**Commit:** `fix(ICR-245): match erase visitor ids regardless of letter case`
