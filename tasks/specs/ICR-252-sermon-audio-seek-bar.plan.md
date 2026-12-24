# ICR-252 Implementation Plan

Spec: `tasks/specs/ICR-252-sermon-audio-seek-bar.md`. Three checkpoints, then the full local
verification stack before the first gate.

## Checkpoint 1: Seek bar hit target, contrast tokens, and `aria-valuetext`, test first (AC 1, 2, 3)

**Files touched**

- `apps/web/src/components/features/sermon-details/SermonAudioPlayer.test.tsx` (write first for red proof)
- `apps/web/src/components/features/sermon-details/SermonAudioPlayer.tsx`

**Steps**

1. Update `SermonAudioPlayer.test.tsx`:
   - Capture the `HTMLMediaElement.prototype.currentTime` setter in a module-scoped `vi.fn()` spy
     (preserving all existing tests).
   - Add tests asserting:
     - `<input type="range">` has `h-9`, `max-md:min-h-11`, `pointer-coarse:min-h-11`,
       `bg-transparent`, `touch-pan-y`, and does not have `h-1.5` or `bg-border`; its immediate
       wrapper has `min-w-0` and `flex-1` with no negative-inset halo.
     - Initial `aria-valuetext` is `"0:00 / 1:30"` when `durationSeconds={90}` and `"0:00 / 0:00"`
       with `[data-slot="seek-fill"]` width `"0%"` when `durationSeconds` is omitted.
     - `fireEvent.change(scrubber, { target: { value: "45" } })` calls the `currentTime` setter
       with `45`, updates `scrubber` value to `"45"`, updates `aria-valuetext` to `"0:45 / 1:30"`,
       updates the visible readout to `0:45 / 1:30`, and sets `[data-slot="seek-fill"]` width to
       `"50%"`.
     - `[data-slot="seek-track"]` has `aria-hidden="true"`, `pointer-events-none`, `h-1.5`,
       `bg-muted-foreground`, `dark:bg-muted-foreground/70`, and not `bg-border`;
       `[data-slot="seek-fill"]` has `bg-primary`; `<input type="range">` carries semantic WebKit
       and Firefox thumb classes (`[&::-webkit-slider-thumb]:bg-primary`,
       `[&::-webkit-slider-thumb]:border-background`, `[&::-moz-range-thumb]:bg-primary`,
       `[&::-moz-range-thumb]:border-background`).
     - Reading `packages/ui/src/tokens.css`, the WCAG 2.x relative-luminance contrast against the
       player surface (`--muted` at 0.3 alpha composited over `--background`) is `>= 3.0` for light
       `--muted-foreground`, dark `--muted-foreground` at 0.7 alpha, and `--primary` in both light
       and dark modes.
2. Run `pnpm --filter @idcr/web exec vitest run src/components/features/sermon-details/SermonAudioPlayer.test.tsx`
   and confirm the new tests fail on the old code (red proof) while existing tests pass.
3. Update `SermonAudioPlayer.tsx`:
   - Import `cn` from `@idcr/ui`.
   - Compute `safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0` and
     `progressPercent = safeDuration > 0 ? Math.min(100, Math.max(0, (currentTime / safeDuration) * 100)) : 0`.
   - Render the `relative flex min-w-0 flex-1 items-center` wrapper containing:
     - `<div aria-hidden="true" data-slot="seek-track" className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-muted-foreground dark:bg-muted-foreground/70">`
       with `<div data-slot="seek-fill" className="h-full bg-primary" style={{ width: `${progressPercent}%` }} />`.
     - `<input type="range" min={0} max={safeDuration} value={currentTime} step={1} aria-label={t("seek")} aria-valuetext={`${formatTime(currentTime)} / ${formatTime(safeDuration)}`} onChange={handleSeek} className={cn(...)} />`
       with `relative h-9 max-md:min-h-11 pointer-coarse:min-h-11 w-full cursor-pointer touch-pan-y appearance-none rounded-md bg-transparent`,
       keyboard `focus-visible` ring (`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background`),
       transparent WebKit/Firefox runnable track (`h-1.5 rounded-full bg-transparent`), and 18px
       (`h-4.5 w-4.5`) semantic `bg-primary border-2 border-solid border-background box-border`
       thumb (`-mt-1.5` on WebKit, `active:[&::-webkit-slider-thumb]:scale-110` /
       `active:[&::-moz-range-thumb]:scale-110` with `transition-transform`).

**Verification**

- `pnpm --filter @idcr/web exec vitest run src/components/features/sermon-details/SermonAudioPlayer.test.tsx src/design-tokens.test.ts` passes.
- `pnpm type-check` and `pnpm lint` pass.

**Commit:** `feat(ICR-252): enlarge sermon audio seek bar hit target and contrast`

## Checkpoint 2: Playwright E2E coverage for hit target, seeking, and contrast (AC 1, 2, 3)

**Files touched**

- `apps/web/e2e/public/sermon-audio-seek-bar.spec.ts`

**Steps**

1. Author `apps/web/e2e/public/sermon-audio-seek-bar.spec.ts` following the
   `sermon-audio-language-interpreter.spec.ts` / `reduced-motion-and-layers.spec.ts` discovery pattern
   (discover the first sermon with an audio player on `/es-AR/predicas`; skip cleanly if none exists;
   no writes):
   - **Hit area & zero overlap (AC 1):** verify `input[type="range"]` bounding box is `>= 44px` tall
     and `>= 44px` wide with zero rectangle overlap against the play/pause and speed buttons at
     375×812 (narrow viewport), 375×812 with touch, and 1024×768 with touch (`pointer: coarse`), and
     that `elementFromPoint` near the top (`y + 4`) and bottom (`y + height - 4`) of the seek box
     resolves to the range input.
   - **Tap, drag, and arrow keys (AC 2):** tap inside the upper band of the 44px hit box (`y + 8`,
     outside the 6px visual track), drag across the bar (25% → 75%), and press `ArrowRight` /
     `ArrowLeft`, verifying input value, `aria-valuetext`, and (when audio metadata is loaded)
     `audio.currentTime` update as expected.
   - **Light & dark contrast (AC 3):** measure computed colors of `[data-slot="seek-track"]`,
     `[data-slot="seek-fill"]`, and `::-webkit-slider-thumb` against the rendered player surface in
     both light and dark themes and assert WCAG contrast `>= 3.0`.
2. Run `pnpm type-check` and `pnpm lint` to ensure the new Playwright spec compiles cleanly with
   strict TypeScript and ESLint.

**Verification**

- `pnpm type-check` and `pnpm lint` pass (the spec runs live during preview/staging QA via
  `BASE_URL=<target> pnpm --filter @idcr/web exec playwright test e2e/public/sermon-audio-seek-bar.spec.ts`).

**Commit:** `test(ICR-252): add e2e coverage for sermon audio seek bar`

## Checkpoint 3: Changeset, lessons check, and full local gates (AC 4)

**Files touched**

- `.changeset/icr-252-sermon-audio-seek-bar.md`
- `<mainRepoRoot>/tasks/lessons.md` (gitignored — record any lesson learned or explicitly note
  nothing learned; never committed to the worktree)

**Steps**

1. Add `.changeset/icr-252-sermon-audio-seek-bar.md`:

   ```markdown
   ---
   "@idcr/web": minor
   ---

   ICR-252: enlarge sermon audio seek bar hit target to 44px on mobile and coarse pointers, add semantic 3:1 contrast track/fill/thumb styling, and expose formatted time in aria-valuetext
   ```

2. Record any lesson learned (or nothing learned) in `<mainRepoRoot>/tasks/lessons.md` per canon
   rule 15 (no docs in `docs/` need updating per spec `## Documents to update`).
3. Run the full local verification suite from the worktree root:
   - `pnpm type-check`
   - `pnpm lint`
   - `pnpm test:local`
   - `pnpm build:local`

**Verification**

- All four commands (`pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local`) exit 0.

**Commit:** `chore(ICR-252): add @idcr/web changeset for sermon audio seek bar`
