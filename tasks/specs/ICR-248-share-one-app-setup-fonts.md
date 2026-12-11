# ICR-248: Share one app setup — fonts, theme provider and toggle, base stylesheet

Both apps (`apps/web`, `apps/admin`) take their `next/font` setup, their `next-themes` provider, their
theme toggle and their `@layer base` rules from `@idcr/ui`, each defined once. Nothing a visitor or a
minister sees changes. Owner standing answer (2026-12-11, ICR-248): build in parallel with ICR-247,
rebase on `main` and merge only after ICR-247 merges; one toggle with three variants that keep each
app's current look; criterion 5 runs on both previews with staging as the font baseline.

## Acceptance criteria reading

1. **Fonts defined once in `@idcr/ui`, imported by all five files.**
   New module `packages/ui/src/fonts.ts`, exported as the subpath `@idcr/ui/fonts` (not from the root
   barrel). It holds the only `next/font/google` calls in the repo:

   ```ts
   import { Outfit, Playfair_Display } from "next/font/google";

   export const outfit = Outfit({
     subsets: ["latin"],
     variable: "--font-outfit",
   });
   export const playfairDisplay = Playfair_Display({
     subsets: ["latin"],
     variable: "--font-playfair",
   });
   /** Both font CSS variables, for the root `<body>` className. */
   export const fontVariables = `${outfit.variable} ${playfairDisplay.variable}`;
   ```

   No `"use client"` (it is imported by server layouts and by the client `global-error.tsx`). The
   variable names stay `--font-outfit` / `--font-playfair` because `tokens.css:76-77` reads them.
   The five call sites drop their local `Outfit(...)` / `Playfair_Display(...)` calls and write
   `className={`${fontVariables} font-sans antialiased …`}` with their current remaining classes
   unchanged: `apps/web/src/app/[locale]/layout.tsx`, `apps/web/src/app/not-found.tsx`,
   `apps/web/src/app/global-error.tsx`, `apps/admin/src/app/[locale]/layout.tsx`,
   `apps/admin/src/app/not-found.tsx`. After the change no non-test file under `apps/*/src` imports
   `next/font/google`. (The font-family strings in `apps/admin/src/lib/pwa/offline-html.ts` and the
   sermon PDF/predica HTML are not `next/font` and stay — the ticket puts the offline page out of scope.)

   **Docs check (standing rule 2).** The installed Next.js 16.2.11 docs
   (`node_modules/next/dist/docs/01-app/03-api-reference/02-components/font.md`, "Using a font
   definitions file") document loading fonts once in a shared module and importing the font objects
   elsewhere. They do **not** say whether that module may live in a workspace package compiled
   through `transpilePackages`. This is **not verified by the docs**; checkpoint 1 proves it by
   building both apps and checking the served CSS and computed fonts before any other work. The
   implementer also re-reads the current nextjs.org `next/font` page at checkpoint 1 and records what
   it says in `docs/architecture/monorepo-packages.md`.

2. **One `ThemeProvider` and one `ThemeToggle`, both in `@idcr/ui`, used by both apps, with each
   app's own `es-AR` / `en-US` labels.**
   New subpath `@idcr/ui/theme` → `packages/ui/src/theme/index.ts`, re-exporting:
   - `packages/ui/src/theme/ThemeProvider.tsx` (`"use client"`):

     ```tsx
     export interface ThemeProviderProps {
       readonly children: React.ReactNode;
     }
     export function ThemeProvider({ children }: ThemeProviderProps) {
       return (
         <NextThemesProvider
           attribute="class"
           defaultTheme="system"
           enableSystem
           disableTransitionOnChange
         >
           {children}
         </NextThemesProvider>
       );
     }
     ```

     Settings are fixed inside the component, so no app can drift (no prop pass-through).

   - `packages/ui/src/theme/ThemeToggle.tsx` (`"use client"`):

     ```ts
     export interface ThemeToggleLabels {
       /** Accessible name (and menu text) while the light theme is showing. */
       readonly toDark: string;
       /** Accessible name (and menu text) while the dark theme is showing. */
       readonly toLight: string;
     }
     export interface ThemeToggleProps {
       /** ghost: web navbar round icon · outline: admin topbar icon · menu: web mobile-menu labeled row */
       readonly variant: "ghost" | "outline" | "menu";
       readonly labels: ThemeToggleLabels;
       readonly className?: string;
     }
     ```

     Rendering, copied from today's two components so nothing visible changes (all three build on
     `Button`, whose `max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11`
     already give the 44px coarse-pointer target):

     | variant   | mounted                                                                                                                                                                                                                                                           | before mount (SSR + hydration pass)                                                                       |
     | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
     | `ghost`   | `Button variant="ghost" size="icon"`, `aria-label` + `title` = label, `cn("rounded-full transition-colors", className)`, `Sun`/`Moon` `size-4` `aria-hidden`                                                                                                      | `Button variant="ghost" size="icon" aria-hidden disabled className={cn("rounded-full", className)}`       |
     | `outline` | `Button variant="outline" size="icon"`, `aria-label` = label (no `title`), icon `size-4`                                                                                                                                                                          | `Button variant="outline" size="icon" aria-hidden disabled className={className}`                         |
     | `menu`    | `Button variant="outline"`, `aria-label` = label, `cn("w-full justify-start gap-2.5 rounded-lg border-border bg-card text-card-foreground hover:bg-accent hover:text-accent-foreground", className)`, icon `size-4 shrink-0 aria-hidden` + `<span>{label}</span>` | `Button variant="outline" aria-hidden disabled className={cn("w-full justify-start gap-2.5", className)}` |

     Label = `resolvedTheme === "dark" ? labels.toLight : labels.toDark`; click calls
     `setTheme(isDark ? "light" : "dark")`. "Mounted" comes from
     `useSyncExternalStore(subscribeNoop, () => true, () => false)` — the server snapshot keeps SSR
     and the hydration pass on the placeholder (no mismatch), without the
     `eslint-disable react-hooks/set-state-in-effect` both current copies carry.
     The component imports nothing from `next-intl`.

   Call sites:
   - `apps/web/src/components/shared/navbar/Navbar.tsx`: `const tTheme = useTranslations("theme")`,
     `const themeLabels = { toDark: tTheme("toggleDark"), toLight: tTheme("toggleLight") }`.
     Desktop: `<ThemeToggle variant="ghost" labels={themeLabels} className={useSolidAppearance ?
"text-foreground/80 hover:bg-accent hover:text-foreground" : "text-white/90 hover:bg-white/15
hover:text-white"} />` (the hero see-through colours move here from the old `isSolid` prop, with
     the "intentional media-overlay exception" comment). Mobile menu: `<ThemeToggle variant="menu"
labels={themeLabels} />`.
   - `apps/admin/src/components/shell/topbar.tsx` (async server component): `const tTheme = await
getTranslations("theme")`, `<ThemeToggle variant="outline" labels={{ toDark:
tTheme("toggleDark"), toLight: tTheme("toggleLight") }} />`.
   - `ThemeProvider` from `@idcr/ui/theme` in the five files of AC1, with no props.
   - Deleted: `apps/web/src/components/shared/theme-toggle/` (whole folder),
     `apps/admin/src/components/theme/` (`theme-provider.tsx`, `theme-toggle.tsx`).
   - Translations stay where they are: `apps/web/public/locales/{es-AR,en-US}.json` and
     `apps/admin/messages/{es-AR,en-US}.json`, key `theme.toggleDark` / `theme.toggleLight`.

3. **Both `globals.css` import a shared base stylesheet and keep only `@source` and app-specific
   rules.** New `packages/ui/src/base.css` holds today's `@layer base { … }` block verbatim; new export
   `"./base.css": "./src/base.css"`. Both `apps/{web,admin}/src/app/globals.css` become exactly
   (still byte-identical; there are no app-specific rules today):

   ```css
   @import "tailwindcss";
   @import "@idcr/ui/tokens.css";
   @import "@idcr/ui/base.css";
   @source "../../../../packages/ui";
   ```

   Tailwind v4 inlines package `@import`s before it runs `@apply`, exactly as it already does for
   `tokens.css`; checkpoint 3 proves the compiled CSS still has the `body` / `h1–h6` / `*` rules.

4. **`clsx` and `tailwind-merge` gone from both apps' `package.json`.** Removed from
   `dependencies` of `apps/web/package.json` and `apps/admin/package.json`; `pnpm install` updates
   `pnpm-lock.yaml`. `packages/ui` keeps both (its `cn()` uses them). No app source imports either
   (checked: zero hits).

5. **Browser check on both previews.** QA stage, per the owner's answer: `preview` (web) and
   `previewAdmin` (admin), light and dark, desktop and mobile; fonts match staging (computed
   `font-family` of `body` and `h1` contains Outfit / Playfair Display, same as staging); toggling
   switches `<html class>` with no flash of the wrong theme on load with a stored or system dark
   preference; zero hydration warnings in the console. Staging is checked again after merge. The
   build supports it with two new Playwright specs (checkpoint 5) and the SSR/hydration unit test of
   the toggle.

6. **Gates green:** `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local`.

## Files to add or change

| File                                                                                 | Change                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/ui/src/fonts.ts`                                                           | new, AC1                                                                                                                                                                                                                                                                                                                                                         |
| `packages/ui/src/theme/{ThemeProvider.tsx,ThemeToggle.tsx,index.ts}`                 | new, AC2                                                                                                                                                                                                                                                                                                                                                         |
| `packages/ui/src/base.css`                                                           | new, AC3 (moved block)                                                                                                                                                                                                                                                                                                                                           |
| `packages/ui/package.json`                                                           | `exports` add `"./fonts": "./src/fonts.ts"`, `"./theme": "./src/theme/index.ts"`, `"./base.css": "./src/base.css"`; `peerDependencies` add `"next": "^16.0.0"`, `"next-themes": "^0.4.0"`; `devDependencies` add `"next": "^16.2.11"`, `"next-themes": "^0.4.6"`. `sideEffects` unchanged (`base.css` is only reached through CSS `@import`, never a JS import). |
| `packages/ui/src/index.ts`                                                           | unchanged — the root barrel stays free of `next/*` and `next-themes`                                                                                                                                                                                                                                                                                             |
| `apps/web/src/app/[locale]/layout.tsx`, `not-found.tsx`, `global-error.tsx`          | fonts + `ThemeProvider` from `@idcr/ui`                                                                                                                                                                                                                                                                                                                          |
| `apps/admin/src/app/[locale]/layout.tsx`, `not-found.tsx`                            | same (sensitive path `apps/admin/src/app/**`: import swap only)                                                                                                                                                                                                                                                                                                  |
| `apps/web/src/components/shared/navbar/Navbar.tsx`                                   | shared toggle, labels + colour className                                                                                                                                                                                                                                                                                                                         |
| `apps/admin/src/components/shell/topbar.tsx`                                         | shared toggle, labels from `getTranslations("theme")`                                                                                                                                                                                                                                                                                                            |
| `apps/web/src/components/shared/theme-toggle/*`, `apps/admin/src/components/theme/*` | deleted                                                                                                                                                                                                                                                                                                                                                          |
| `apps/{web,admin}/src/app/globals.css`                                               | base block replaced by `@import "@idcr/ui/base.css";`                                                                                                                                                                                                                                                                                                            |
| `apps/{web,admin}/package.json`                                                      | drop `clsx`, `tailwind-merge` (keep `next-themes`: it satisfies the new `@idcr/ui` peer)                                                                                                                                                                                                                                                                         |
| `pnpm-lock.yaml`                                                                     | regenerated by `pnpm install`                                                                                                                                                                                                                                                                                                                                    |
| `.changeset/icr-248-share-app-setup.md`                                              | `"@idcr/ui": minor` (new exports; `feat` → minor per `docs/architecture/versioning.md`)                                                                                                                                                                                                                                                                          |

### Tests, and how each fails on the old code

- `packages/ui/src/fonts.test.ts` (new) — `vi.mock("next/font/google")` with spies; asserts `Outfit`
  and `Playfair_Display` are each called once with `{ subsets: ["latin"], variable:
"--font-outfit" | "--font-playfair" }` and that `fontVariables` joins both `.variable`s. _Old code:_
  `fonts.ts` does not exist.
- `packages/ui/src/theme/ThemeProvider.test.tsx` (new) — mocks `next-themes`' `ThemeProvider` to
  capture props; asserts `attribute="class"`, `defaultTheme="system"`, `enableSystem`,
  `disableTransitionOnChange`, children rendered. _Old code:_ module missing.
- `packages/ui/src/theme/ThemeToggle.test.tsx` (new; ports the web `ThemeToggle.test.tsx` with labels
  as props) — for each variant × light/dark: accessible name is the right label, click calls
  `setTheme` with the other theme, `max-md:min-h-11` + `pointer-coarse:min-h-11` present; `ghost`
  has `rounded-full` and `title`, `outline` has `border-input` and no `title`, `menu` shows the label
  as visible text; a caller `className` (`text-white/90 hover:bg-white/15`) wins over the ghost
  defaults. SSR test: `renderToString` gives the disabled `aria-hidden` placeholder with no label,
  for both themes; then `hydrateRoot` on that markup with `console.error` spied records no call
  (no hydration mismatch). _Old code:_ module missing.
- `packages/ui/src/design-tokens.test.ts` (extended) — `fonts.ts` and `theme/index.ts` are in the
  no-`"use client"` list; `theme/ThemeProvider.tsx` and `theme/ThemeToggle.tsx` start with
  `"use client"`; `index.ts` does not reference `./fonts`, `./theme`, `next/` or `next-themes`;
  `package.json` `exports` has `./fonts`, `./theme`, `./base.css` and `peerDependencies` has `next`
  and `next-themes`; `base.css` contains `@layer base`, `@apply font-sans antialiased bg-background
text-foreground` and the `h1`–`h6` `@apply font-serif font-bold tracking-tight`. _Old code:_ files
  and export keys missing.
- `apps/web/src/design-tokens.test.ts` — the test at lines 151-175 is replaced: the three web files
  contain `from "@idcr/ui/fonts"`, `from "@idcr/ui/theme"` and `fontVariables`, and none contains
  `next/font` or `Nunito_Sans`; no non-test file under `src/` imports `next/font/google` or
  `next-themes`; `src/components/shared/theme-toggle` does not exist; `app/globals.css` equals the
  four lines of AC3; the retired-dependency list gains `clsx` and `tailwind-merge`. _Old code:_ each
  file calls `Outfit(...)` and imports `next-themes`, the folder exists, `globals.css` has the base
  block, both deps are declared.
- `apps/admin/src/design-tokens.test.ts` — same assertions for the two admin files,
  `src/components/theme` absent, `globals.css` exact, `clsx`/`tailwind-merge` undeclared.
  _Old code:_ fails on all of them.
- `apps/{web,admin}/src/app/[locale]/layout.metadata.test.ts` — replace `vi.mock("next/font/google")`
  with `vi.mock("@idcr/ui/fonts", () => ({ fontVariables: "--font-outfit --font-playfair" }))`; web
  replaces `vi.mock("next-themes")` with `vi.mock("@idcr/ui/theme", () => ({ ThemeProvider: ({ children }) => children }))`
  (admin adds the same mock if the test renders the layout). Mocking the boundary the layouts import
  keeps these tests independent of which `next` copy `packages/ui` resolves. _Old code:_ n/a (kept green).
- `apps/web/src/components/shared/navbar/Navbar.test.tsx` — keeps its `next-themes` mock and real
  `es-AR` / `en-US` messages (the web locale-label test for AC2); adds: with `variant="overlay"` and
  no scroll the desktop toggle has `text-white/90`, with `variant="solid"` it has
  `text-foreground/80`; with `mockResolvedTheme = "dark"` both toggles are named "Cambiar a modo
  claro" / "Switch to light mode". _Old code:_ passes too (behaviour kept); it is the regression guard.
- `apps/admin/src/components/shell/topbar.test.tsx` — drop the mock of the deleted
  `@src/components/theme/theme-toggle`; mock `next-themes` `useTheme` (light); assert a button named
  `theme.toggleDark` (the key-echo mock) with `border-input`, and clicking it calls
  `setTheme("dark")`. _Old code:_ the old admin toggle was mocked out, so the new assertions fail
  against the stub.
- `apps/web/e2e/public/theme-and-fonts.spec.ts` (new, `e2ePublic`) and
  `apps/admin/e2e/admin/theme-and-fonts.smoke.spec.ts` (new, `e2eAdmin`, anonymous `/es-AR/login`
  and `/en-US/login`) — with `colorScheme: "dark"` the `<html>` has class `dark` at
  `DOMContentLoaded` (read through an init script, so before hydration — the no-flash check); with
  `"light"` it does not; computed `font-family` of `body` matches `/Outfit/` and of the first
  heading `/Playfair Display/`; no console message matching `/hydrat/i`. Web only: clicking the
  desktop toggle flips `<html class>` and persists across reload (`localStorage.theme`). Run against a
  `BASE_URL`. _Old code:_ would pass — they guard the move, not the old bug.

## Assumptions

1. **Fonts and theme ship as subpaths `@idcr/ui/fonts` and `@idcr/ui/theme`, not through the root
   barrel.** The ticket allows "a `fonts` module"; the barrel is imported by plain-Node code
   (email templates and predica scripts use `BRAND_COLORS`/`LOGO`) and by every app test, where a
   `next/font` call would throw outside Next. Keeping `next/*` and `next-themes` out of the barrel
   keeps that code working. Source: ticket Approach, scout brief, `packages/ui/src/design-tokens.test.ts`
   ("root barrel RSC-safe").
2. **`next` and `next-themes` become peer (and dev) dependencies of `@idcr/ui`; both apps keep
   `next-themes` declared** because the app provides the peer. AC4 names only `clsx` and
   `tailwind-merge`. Checkpoint 1 confirms `packages/ui` resolves the _same_ `next` and `next-themes`
   directories as both apps (`readlink -f`); one copy is required for a single theme context and for
   `vi.mock("next-themes")` in `Navbar.test.tsx` to reach the shared toggle.
3. **`ThemeProvider` takes only `children`;** its settings are fixed (`class`, `system`,
   `enableSystem`, `disableTransitionOnChange`). Source: ticket Approach and the ICR-240 standing
   answer (`defaultTheme="system"`).
4. **Toggle variants are named `ghost`, `outline`, `menu`; labels come in as `{ toDark, toLight }`;
   the web hero colours come in through `className`.** Source: owner standing answer ICR-248.
5. **The 44px coarse-pointer target needs no new class:** `Button`'s `icon` and `default` sizes
   already carry `max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11`
   (`packages/ui/src/components/button/Button.tsx`). Source: ICR-240 standing answer, owner answer
   "no other visible change".
6. **"Mounted" uses `useSyncExternalStore` instead of `useEffect` + `eslint-disable`.** Same placeholder
   on the server and in the hydration pass; it removes a check suppression, which the owner's global
   rules forbid adding to new code. When the mobile menu opens after hydration, the menu toggle now
   renders its label on the first frame instead of one frame later — not a visible change.
7. **The ghost placeholder now also receives the Navbar's colour className.** It is empty and
   disabled, so the colour shows nothing.
8. **`base.css` is not added to `sideEffects`;** only CSS `@import`s reach it, and the existing test
   pins `sideEffects` to `["./src/tokens.css"]`. Source: ICR-241 lesson (sideEffects exists for JS
   tree-shaking).
9. **Changeset is `minor` for `@idcr/ui`;** the apps get the cascade patch. Source:
   `docs/architecture/versioning.md` (`feat` → minor; `updateInternalDependencies: "patch"`).
10. **If checkpoint 1 shows `next/font` cannot run from a transpiled workspace package, the work stops
    there and goes back to the product judge.** No workaround that leaves `next/font` calls in the
    apps ships, because that would drop criterion 1.
11. **Parallel work with ICR-247** (owner answer): after ICR-247 merges, rebase on `main`. Expected
    conflicts: `packages/ui/package.json`, `apps/web/src/app/[locale]/layout.tsx` (ICR-247 moves the
    `Toaster` import), both apps' `design-tokens.test.ts`, `pnpm-lock.yaml` (regenerate with
    `pnpm install`, never hand-merge). ICR-247's new "no `next-intl` under `components/`" test is
    satisfied: the toggle lives in `src/theme/` and imports no `next-intl`.

## Documents to update

- `docs/architecture/design-system.md` — §2: the `globals.css` snippet gains `@import "@idcr/ui/base.css";`;
  "Fonts" item 1 says the variables come from `@idcr/ui/fonts` (`fontVariables`) applied to `<body>`
  in each root layout and error page. §4 "current reality": `ThemeProvider` / `ThemeToggle` (three
  variants) live in `@idcr/ui/theme`.
- `docs/architecture/monorepo-packages.md` — §1: `@idcr/ui` now has five subpath exports (`.`,
  `./tokens.css`, `./base.css`, `./fonts`, `./theme`), `next` / `next-themes` peers, and why `fonts`
  and `theme` stay out of the barrel; the result of the `next/font`-in-a-workspace-package check
  (docs reading + build proof). §7: the fonts half of the contract is now met by `@idcr/ui/fonts`.
  §8: the `globals.css` snippet.
- `docs/architecture/code-patterns-and-conventions.md` — §3.1: `cn()` comes from `@idcr/ui` (the
  `src/utils/cn.ts` path is stale and the apps no longer declare `clsx`/`tailwind-merge`); §5.3: the
  locale layout composes fonts and `ThemeProvider` from `@idcr/ui`.
- `CLAUDE.md` (line 13, `packages/ui` list) — add `ThemeProvider`/`ThemeToggle` (`@idcr/ui/theme`),
  the font definitions (`@idcr/ui/fonts`) and `base.css`.
- `.changeset/icr-248-share-app-setup.md` — new.

## Production steps

### At release time

None.

### Not at release time

None.

## Behaviour preserved

This change moves the font setup, theme provider, theme toggle and base styles into `@idcr/ui`
without changing what either app renders: fonts, colours, the toggle's look, labels, title tooltip
and hit targets in all three placements, system-default theming with no flash, and the base styles
must all stay as they are on staging.
