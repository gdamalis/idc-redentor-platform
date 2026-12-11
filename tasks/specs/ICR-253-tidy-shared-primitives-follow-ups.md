# ICR-253 Tidy the shared primitives follow-ups

Ticket: [ICR-253](https://linear.app/divinelab/issue/ICR-253). Four loose ends from ICR-247's review
(PR #181). Chore, QA light, apps web + admin + ui. The website must look the same; the admin media
picker's warning badge may change look (raw solid amber becomes the warning token tint).

## Reading of the acceptance criteria

1. **Prettier.** `prettier --check` passes on
   `apps/web/src/components/features/contact-form/formFields.tsx` and
   `apps/web/src/components/shared/subscribe-banner/SubscribeBanner.tsx` (both fail on main today).
   Fixed by `prettier --write` on those two files only; formatting only, no token change.
2. **Design-system doc.** In `docs/architecture/design-system.md` §5:
   - the sentence calling the table the "full current `apps/web/src/components/ui/` inventory" says
     it is the inventory as it stood when ICR-247 started, with several rows since migrated;
   - the parenthetical "(ICR-247 has since promoted five of them plus Toast and a Spinner…)", which
     counts Toast twice, names the promoted pieces: ICR-247 promoted Toast, Divider, Typography,
     Container and SectionHeader from that list, plus Spinner (formerly `LoadingSpinner`); IconCard
     stays app-local;
   - the table header reads `Status (after ICR-241, ICR-37 & ICR-247)`.
     The §4 count of 26 is already correct and stays.
3. **Spinner.** The second `<path>` in `packages/ui/src/components/spinner/Spinner.tsx` loses
   `fill="currentFill"`. That value is not a valid paint, so browsers already ignore it and the
   path inherits `fill: currentColor` from the svg's `fill-current` class: rendering is unchanged.
   The unit test pins the svg classes (`text-current/30 fill-current`) and the path fills (first
   `currentColor`, second no `fill` attribute).
4. **Media picker.** `apps/admin/src/components/content/media/media-picker.tsx` has no raw palette
   colour class. The hint (~line 307) uses `text-warning-fg`; the missing-description badge
   (~line 398) is `<Badge variant="warning">` from `@idcr/ui` (warning-fg/-bg/-border, which carry
   light and dark values in `packages/ui/src/tokens.css`), keeping the compact size via
   `className="rounded px-1.5 text-2xs"` (tailwind-merge resolves `text-2xs` over Badge's `text-xs`,
   since `2xs` is a t-shirt size to it). The file joins the `it.each` raw-palette guard.
5. `pnpm type-check`, `pnpm lint`, `pnpm test:local` green.

## Files and tests

| File                                                  | Change                                                                                                                                                | How the test fails on the old code                |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `apps/web/.../contact-form/formFields.tsx`            | `prettier --write`                                                                                                                                    | `prettier --check` warns on both files today      |
| `apps/web/.../subscribe-banner/SubscribeBanner.tsx`   | `prettier --write`                                                                                                                                    | same                                              |
| `docs/architecture/design-system.md`                  | §5 sentence, parenthetical, header (AC 2)                                                                                                             | doc change; reviewed, no test                     |
| `packages/ui/src/components/spinner/Spinner.tsx`      | drop `fill="currentFill"`                                                                                                                             | —                                                 |
| `packages/ui/src/components/spinner/Spinner.test.tsx` | new case: svg class contains `fill-current` and `text-current/30`; paths[0] has `fill="currentColor"`; paths[1] has no `fill` attribute               | paths[1] has `fill="currentFill"`                 |
| `apps/admin/.../media/media-picker.tsx`               | hint `text-warning-fg`; badge → `Badge variant="warning"` (import from `@idcr/ui`)                                                                    | —                                                 |
| `apps/admin/src/design-tokens.test.ts`                | add `"components/content/media/media-picker.tsx"` to the `it.each` raw-palette list                                                                   | regex `amber-\d{2,3}` hits lines 307 and 398      |
| `apps/admin/.../media/media.test.tsx`                 | in the existing "AC3 undescribed image lock" test, assert the badge's class contains `text-warning-fg`, `bg-warning-bg` and `text-2xs`, not `text-xs` | old badge has `text-amber-900`, no warning tokens |
| `.changeset/icr-253-tidy-shared-primitives.md`        | `"@idcr/ui": patch`, `"@idcr/admin": patch` (web is formatting only)                                                                                  | —                                                 |

## Assumptions

- The badge keeps its compact box (`rounded`, `px-1.5`, 11px `text-2xs`) rather than Badge's pill
  shape; only its colours move to tokens. Source: ticket AC 4 asks for tokens, not a new shape; owner
  brief ICR-247 standing answer made the badge `text-2xs`.
- The badge gains Badge's 1px warning border; accepted because the ticket states only the website must
  stay visually unchanged (Summary "no visible change on the website"; Scope).
- A changeset is added, as every merged ticket on this repo does (ICR-245, ICR-247); web gets none
  because its files only change formatting.
- Other admin raw-amber users (`media-upload-panel.tsx`, `users/invite-dialog.tsx`,
  `site/seo-entry-editor.tsx`) stay out of scope (ticket Scope: "Out: other admin screens"); listed
  as stray observations for the runner.

## Documents to update

- `docs/architecture/design-system.md` §5 (this is AC 2 itself). No other doc goes stale.

## Production steps

### At release time

None.

### Not at release time

None.
