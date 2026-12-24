# ICR-252 Sermon audio seek bar is too thin to drag on phones

Ticket: [ICR-252](https://linear.app/divinelab/issue/ICR-252). Follow-up from ICR-37 pre-merge QA.
Commit type: `feat` · QA depth: `light` · Apps: `web`.

## Reading of the acceptance criteria

1. **Hit area ≥44px tall at 375px and on coarse pointers, with zero overlap.**
   - In `apps/web/src/components/features/sermon-details/SermonAudioPlayer.tsx`, replace the bare
     `h-1.5` `<input type="range">` with a layered seek control:
     - A `relative flex min-w-0 flex-1 items-center` container inside the existing controls row
       (`flex items-center gap-3`) so the play button (`shrink-0`, 44×44 on mobile/coarse), seek
       control (`min-w-0 flex-1`), time readout (`shrink-0`), and speed button (`shrink-0`, 44×44 on
       mobile/coarse) stay separated by `gap-3` (12px) with zero bounding-box overlap at 375px (both
       in `SermonDetails.tsx` header audio and `sermon-preset.tsx` rich-text embedded audio).
     - The native `<input type="range">` itself owns the layout box height via
       `h-9 max-md:min-h-11 pointer-coarse:min-h-11` (`36px` desktop matching the play button and
       `@idcr/ui` §8 desktop default; `>=44px` on `< md` viewports including 375px and on
       `pointer: coarse` devices including tablets), with `touch-pan-y` so horizontal drags scrub
       cleanly without fighting vertical page scrolling. No negative-inset `::before` halos.
     - A `pointer-events-none aria-hidden="true"` visual track (`h-1.5`, 6px) centered vertically
       behind the transparent `<input type="range">` keeps the visible track thin while the full
       44px box accepts taps and drags.
2. **Dragging, tapping, and keyboard arrow stepping.**
   - Keeping the native `<input type="range" min={0} max={safeDuration} value={currentTime} step={1} onChange={handleSeek}>`
     preserves native pointer tap/drag across the full 44px hit box and native keyboard stepping
     (`ArrowRight`/`ArrowUp` +1s, `ArrowLeft`/`ArrowDown` -1s, `Home`/`End`, `PageUp`/`PageDown`),
     updating `audio.currentTime`, React `currentTime` state, the visible time readout, and the
     progress fill width (`progressPercent`).
   - Add `aria-valuetext={`${formatTime(currentTime)} / ${formatTime(safeDuration)}`}` alongside the
     existing `aria-label={t("seek")}` so screen readers announce formatted playback time instead of
     raw seconds. Guard `safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0`
     and clamp `progressPercent` to `[0, 100]` (0 when `safeDuration === 0`).
   - Add a visible keyboard focus ring on the range input
     (`rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background`).
3. **Track, fill, and thumb meet 3:1 non-text contrast in light and dark mode.**
   - Every visual element uses semantic tokens from `packages/ui/src/tokens.css` (zero raw palette
     classes, no `globals.css` edits, no `packages/ui` edits):
     - **Unfilled track** (`data-slot="seek-track"`): `bg-muted-foreground dark:bg-muted-foreground/70`
       (replaces `bg-border`, which measures 1.16:1 in both themes).
     - **Progress fill** (`data-slot="seek-fill"`): `bg-primary` with `style={{ width: `${progressPercent}%` }}`.
     - **Thumb** (styled on both `::-webkit-slider-thumb` and `::-moz-range-thumb` with
       `appearance-none h-4.5 w-4.5 rounded-full bg-primary border-2 border-solid border-background box-border`
       and WebKit `-mt-1.5` vertical centering on the `h-1.5` transparent runnable track, plus
       `active:scale-110` transition): `bg-primary` with a 2px `border-background` ring for clear
       separation against both track and fill.
   - Verified WCAG 2.x relative-luminance contrast against the player surface (`bg-muted/30`
     composited over `bg-background`; also clears over `bg-card`):
     - Light unfilled track (`muted-foreground`): **4.48:1** (over `card`: 4.63:1) ≥ 3:1
     - Dark unfilled track (`muted-foreground/70`): **3.93:1** (over `card`: 3.80:1) ≥ 3:1 — stays
       visibly dimmer than `primary` so progress fill reads clearly in dark mode too
     - Light fill & thumb (`primary`): **6.42:1** (over `card`: 6.63:1) ≥ 3:1
     - Dark fill & thumb (`primary`): **5.71:1** (over `card`: 5.43:1) ≥ 3:1
4. **Local verification gates.**
   - `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` all pass cleanly.

## Files and tests

| File                                                                         | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | How the test fails on the old code                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/components/features/sermon-details/SermonAudioPlayer.tsx`      | Import `cn` from `@idcr/ui`; wrap `<input type="range">` in `relative flex min-w-0 flex-1 items-center` with `data-slot="seek-track"` (`bg-muted-foreground dark:bg-muted-foreground/70`, `h-1.5`, `pointer-events-none`, `aria-hidden="true"`) and `data-slot="seek-fill"` (`bg-primary`, `width: ${progressPercent}%`); give `<input type="range">` `h-9 max-md:min-h-11 pointer-coarse:min-h-11 bg-transparent touch-pan-y`, `aria-valuetext`, `safeDuration`, focus-visible ring, and WebKit/Firefox track+thumb classes                                                                                   | —                                                                                                                                                                                                                                                                                                                                                       |
| `apps/web/src/components/features/sermon-details/SermonAudioPlayer.test.tsx` | Capture `currentTime` setter spy; add tests for: (1) pointer-aware 44px hit-area classes (`max-md:min-h-11`, `pointer-coarse:min-h-11`, `h-9`, `bg-transparent`, `touch-pan-y`, absence of `h-1.5`/`bg-border` on input); (2) `aria-valuetext` initial & post-seek values, `audio.currentTime` update, readout update, `seek-fill` width update, and zero-duration `0%` clamp; (3) semantic track/fill/thumb classes plus WCAG 1.4.11 ≥3:1 contrast check computed directly from `packages/ui/src/tokens.css` in light & dark                                                                                  | (1) Old `<input>` has `h-1.5` and `bg-border`, missing `max-md:min-h-11`, `pointer-coarse:min-h-11`, `h-9`, `bg-transparent`, `touch-pan-y`. (2) Old `<input>` has no `aria-valuetext` and no `[data-slot="seek-fill"]`. (3) Old DOM has no `[data-slot="seek-track"]` / `[data-slot="seek-fill"]` and uses `bg-border` (1.16:1) with no thumb classes. |
| `apps/web/e2e/public/sermon-audio-seek-bar.spec.ts`                          | New Playwright spec (`e2ePublic`) discovering the first sermon with an audio player on `/es-AR/predicas` (skipping cleanly if none exists) and asserting: (1) ≥44px hit box height & width with zero overlap against play/speed buttons at 375×812 (narrow) and 1024×768 with touch (coarse pointer), plus `elementFromPoint` near top/bottom of the 44px box; (2) tapping in the upper portion of the 44px box, dragging 25%→75%, and `ArrowRight`/`ArrowLeft` stepping update value, `audio.currentTime`, and `aria-valuetext`; (3) computed ≥3:1 contrast of track, fill, and thumb in light and dark modes | (1) Old `<input type="range">` measures 6px tall (< 44px). (2) Tapping outside the 6px line misses the input and `aria-valuetext` is absent. (3) `[data-slot="seek-track"]` is missing and old `bg-border` contrast is 1.16:1.                                                                                                                          |
| `.changeset/icr-252-sermon-audio-seek-bar.md`                                | `"@idcr/web": minor` changeset describing the seek bar touch target, contrast, and `aria-valuetext` improvement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | —                                                                                                                                                                                                                                                                                                                                                       |

## Assumptions

- **Feature-local in `apps/web`, no new `@idcr/ui` primitive or npm dependency.** `@idcr/ui` has no
  slider primitive, no other `<input type="range">` exists in the monorepo, and `docs/architecture/design-system.md`
  §4 keeps feature components app-local while avoiding `packages/ui/**` edits (which would pull
  `apps/admin` into QA and `/design-system` catalog baselines for a `web`-only ticket). Source:
  `docs/architecture/design-system.md` §4, `yoke.config.json` `qa.apps`, and ticket `Apps: web`.
- **Pointer-aware height (`h-9` desktop / `min-h-11` on `max-md` and `pointer-coarse`), real layout
  box only.** Matches the play and speed buttons on `SermonAudioPlayer.tsx:171,223` and the owner's
  standing `P-ICR-6` ruling (2026-12-09) in `docs/architecture/design-system.md` §8 (≥44px touch
  floor on `max-md` / `pointer-coarse`, 36px desktop default, never negative-inset `::before`
  halos).
- **Language-neutral `aria-valuetext` format (`"${formatTime(currentTime)} / ${formatTime(safeDuration)}"`).**
  Matches the player's existing visible time readout (`SermonAudioPlayer.tsx:215`) in both `es-AR`
  and `en-US`, satisfying the ticket's `aria-valuetext` requirement without touching locale message
  files.
- **Unfilled track uses `bg-muted-foreground dark:bg-muted-foreground/70` and fill/thumb use
  `bg-primary` with `border-background`.** Both clear WCAG 1.4.11 (≥3:1) on `bg-muted/30` over
  `bg-background` and `bg-card` in light (4.48:1 / 6.42:1) and dark (3.93:1 / 5.71:1), while keeping
  the unfilled track dimmer than the primary fill in dark mode and passing every rule in
  `apps/web/src/design-tokens.test.ts`. Source: `packages/ui/src/tokens.css`,
  `apps/web/src/design-tokens.test.ts`.
- **Changeset bump is `"@idcr/web": minor`.** `ICR-252` is typed `Improvement` with resolved commit
  type `feat`, which `docs/architecture/versioning.md` maps to `minor` (scoped to `@idcr/web` since
  only `apps/web` changes). Source: `docs/architecture/versioning.md`.

## Documents to update

None. (`docs/architecture/design-system.md` covers shared `@idcr/ui` primitives, which are
unchanged; `docs/product/content-types.md` only names `SermonAudioPlayer`.)

## Production steps

### At release time

None.

### Not at release time

None.
