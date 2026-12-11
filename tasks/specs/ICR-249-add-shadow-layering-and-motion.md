# ICR-249: Shadow, layering and motion tokens plus a reduce-motion rule in `@idcr/ui`

Shadows, the stacking order of overlays and animation speeds become named design-system values in
`packages/ui/src/tokens.css`, every existing usage on both apps moves onto them, and visitors who ask
their device to reduce motion get no sliding, scaling or fading. Owner planning answers (2026-12-11,
ticket comment, binding): three shadow levels `card` / `raised` / `overlay` at today's Tailwind
`shadow-sm` / `md` / `lg` values (the lone `shadow-xl` folds into `overlay`, `hover:shadow-md` becomes
`hover:shadow-raised`, dark mode unchanged); every `z-*` utility uses a named layer, in-component ones
included, with a select or dropdown inside a dialog above the dialog and toasts above everything,
the preview banner included; the spinner keeps turning under reduce motion; under reduce motion the
website's entrance animations render their final state at once, with no opacity fade; the motion
wrapper stays in `apps/web`; inline durations map to the nearest token without changing feel; new
`:root` / `.dark` tokens are mirrored into `tasks/specs/design-system/styles.css`; AC 4 on admin uses
a non-writing toast trigger if one exists, else a live stacking probe (ICR-240 precedent).

Out of scope: redesigning animations, new motion effects, the lint rule that bans raw values
(a later ticket in the same project), installing `tw-animate-css`.

## Docs checked (standing rule)

- **Tailwind CSS v4** (tailwindcss.com, fetched 2026-12-11; installed `tailwindcss@4.1.17`):
  `--shadow-*` and `--ease-*` are documented theme namespaces ("Customizing your theme" on the
  box-shadow and transition-timing-function pages). `z-index` and `transition-duration` have **no
  documented theme namespace**; their docs offer only `z-(<custom-property>)` /
  `duration-(<custom-property>)`. The compiled source does read undocumented `--z-index-*` and
  `--transition-duration-*` keys; this spec does not rely on undocumented keys. Layers use the
  documented `@utility` directive; durations use the documented `duration-(--duration-*)` form.
- Proven with a scratch compile through `@tailwindcss/node@4.1.17` (same engine as the apps):
  `shadow-card` from `@theme inline { --shadow-card: <sm value> }` emits CSS byte-identical to
  `shadow-sm` and to bare `shadow` (both
  `0 1px 3px 0 var(--tw-shadow-color, rgb(0 0 0 / 0.1)), 0 1px 2px -1px var(--tw-shadow-color, rgb(0 0 0 / 0.1))`);
  `@utility z-modal { z-index: var(--z-modal); }` emits `.z-modal` and works under variants
  (`md:z-modal`); `--default-transition-duration: var(--duration-fast)` in `@theme inline` makes
  `transition-colors` / `transition-all` emit `transition-duration: var(--tw-duration, var(--duration-fast))`;
  `duration-(--duration-normal)` emits `--tw-duration: var(--duration-normal); transition-duration: var(--duration-normal)`.
- **Motion for React `MotionConfig`** (motion.dev/docs/react-motion-config and react-accessibility,
  fetched 2026-12-11; installed `framer-motion@12.23.24`): `reducedMotion="user"` respects the device
  setting and "transform and layout animations will be disabled", while "preserving the animation
  of other values like opacity". Confirmed in source: under reduced motion only `positionalKeys`
  (x, y, scale, rotate, width, height, …) get `{ type: false }`; opacity keeps its transition and
  delay. So `MotionConfig` alone does **not** meet the owner's "no opacity fade"; the entrance helper
  below does.
- **tailwind-merge 3.4.0** (used by `cn`): without configuration it classifies `shadow-card` as a
  shadow **colour** (so `cn("shadow-card", "shadow-black/20")` drops `shadow-card`) and does not
  recognise `z-modal` as a z-index (so `cn("z-50", "z-modal")` keeps both). Verified by running it.
  `cn` is extended below.

## Acceptance criteria reading

### AC 1: `tokens.css` defines named elevation, z-index, duration and easing tokens, documented in `design-system.md`

`packages/ui/src/tokens.css` gains:

```css
@theme inline {
  /* …existing… */
  /* Elevation (ICR-249): today's Tailwind v4 sm / md / lg values, same in dark mode. */
  --shadow-card: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1);
  --shadow-raised:
    0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1);
  --shadow-overlay:
    0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1);
  /* Every bare `transition*` utility takes the motion tokens by default. */
  --default-transition-duration: var(--duration-fast);
  --default-transition-timing-function: var(--ease-standard);
  --animate-highlight: highlight 1s var(--ease-gentle) forwards; /* was `ease-in-out`: same curve */
}

:root {
  /* …existing… */
  /* Layers (ICR-249), bottom to top. overlay = modal on purpose: a nested dialog's backdrop must
     cover the dialog under it, which only DOM order decides when the values are equal. */
  --z-base: 0;
  --z-raised: 10; /* lift inside one component: hero copy over its backdrop, sticky table
                         cells, the editor toolbar that slides under the page's sticky header */
  --z-sticky: 20; /* page-level sticky header (admin entry editor) */
  --z-fixed: 40; /* fixed app chrome: website navbar, admin mobile nav, consent banner */
  --z-overlay: 50; /* dialog backdrop */
  --z-modal: 50; /* dialog panel */
  --z-dropdown: 60; /* select, dropdown menu, tooltip: above an open dialog */
  --z-banner: 70; /* website draft-preview banner */
  --z-toast: 100; /* above everything */
  /* Motion (ICR-249): every duration in use today, exactly. */
  --duration-fast: 150ms; /* Tailwind's default transition; like/unlike icon */
  --duration-normal: 300ms; /* navbar background */
  --duration-slow: 400ms; /* blog/sermon card entrance */
  --duration-slower: 500ms; /* card image hover zoom */
  --duration-slowest: 700ms; /* photo grid hover zoom */
  --ease-standard: cubic-bezier(
    0.4,
    0,
    0.2,
    1
  ); /* Tailwind's default transition curve */
  --ease-gentle: ease-in-out; /* the header highlight sweep */
}

/* One static utility per layer (z-index has no Tailwind theme namespace). */
@utility z-base {
  z-index: var(--z-base);
}
@utility z-raised {
  z-index: var(--z-raised);
}
@utility z-sticky {
  z-index: var(--z-sticky);
}
@utility z-fixed {
  z-index: var(--z-fixed);
}
@utility z-overlay {
  z-index: var(--z-overlay);
}
@utility z-modal {
  z-index: var(--z-modal);
}
@utility z-dropdown {
  z-index: var(--z-dropdown);
}
@utility z-banner {
  z-index: var(--z-banner);
}
@utility z-toast {
  z-index: var(--z-toast);
}
```

No `.dark` entries: dark mode keeps today's values (owner). Shadows live in `@theme inline` as
literals, not in `:root`, so Tailwind keeps parsing their colours exactly as for `shadow-sm` today
(see Assumptions). TypeScript mirrors, both exported from the root barrel `@idcr/ui` (RSC-safe, no
`"use client"`), so tests, `cn` and Framer Motion read the same names and values:

```ts
// packages/ui/src/layers.ts
/** Named elevation levels → `shadow-card` | `shadow-raised` | `shadow-overlay` (tokens.css). */
export const ELEVATIONS = ["card", "raised", "overlay"] as const;
export type Elevation = (typeof ELEVATIONS)[number];
/** Named z-index layers, bottom to top; mirrors tokens.css `:root --z-*` and its `@utility z-*`. */
export const Z_LAYERS = {
  base: 0,
  raised: 10,
  sticky: 20,
  fixed: 40,
  overlay: 50,
  modal: 50,
  dropdown: 60,
  banner: 70,
  toast: 100,
} as const satisfies Record<string, number>;
export type ZLayer = keyof typeof Z_LAYERS;

// packages/ui/src/motion.ts
/** Durations in seconds (Framer Motion's unit); tokens.css `:root --duration-*` holds them in ms. */
export const MOTION_DURATIONS = {
  fast: 0.15,
  normal: 0.3,
  slow: 0.4,
  slower: 0.5,
  slowest: 0.7,
} as const satisfies Record<string, number>;
export type MotionDurationName = keyof typeof MOTION_DURATIONS;
```

`packages/ui/src/cn.ts` switches to `extendTailwindMerge({ extend: { theme: { shadow: [...ELEVATIONS] },
classGroups: { z: [{ z: Object.keys(Z_LAYERS) }] } } })` so the named utilities merge like the raw ones
did.

`docs/architecture/design-system.md` gains **§4b Elevation, layers and motion**: the three tables
above, the layer order with what sits on each layer, the reduce-motion rule and its spinner
exemption, the website entrance rule, and "how to add a level". §8 records the deviations (below).

### AC 2: no arbitrary `z-[…]` in `apps/*/src` or `packages/ui/src`; every `shadow-*` uses a named elevation token

Read as stricter, per the owner: no `z-` utility other than the nine named layers (no `z-[…]`, no
numeric `z-N`, no `-z-N`, no `z-auto`), and no shadow utility other than `shadow-card`,
`shadow-raised`, `shadow-overlay` (and `shadow-none`) — bare `shadow` and `shadow-sm|md|lg|xl|2xl|xs|2xs|inner`
included. Text shadows written as arbitrary properties (`[text-shadow:…]` on the home CTA) and the
inline `box-shadow:` / `text-shadow:` CSS inside email and image HTML templates are not Tailwind
shadow utilities and are untouched (emails cannot read CSS variables; ICR-243). Also removed, since
the done-when says every animation speed comes from a token: raw `duration-N` classes, and the dead
`tw-animate-css` classes (that package is not installed, so they emit no CSS; removing them changes
nothing a visitor sees but deletes a misleading `duration-500`).

Migration map (every site found by `grep` on 2026-12-11; the implementer re-greps, it is the test
below that decides):

| Today                                                                          | Becomes                      | Sites                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------ | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------- |
| `shadow-sm`, bare `shadow`                                                     | `shadow-card`                | ui: Button ×4, Input, Textarea, Select trigger, Checkbox, Card (`shadow`); web: IconCard, BlogPostCard ×2, SermonCard ×2, OurMissionSection, ComponentCta, Navbar (scrolled), PreviewBanner; admin: verse-picker ×2, rich-text-editor ×2 |
| `hover:shadow-md`                                                              | `hover:shadow-raised`        | IconCard, BlogPostCard, SermonCard, OurMissionSection                                                                                                                                                                                    |
| `shadow-md`                                                                    | `shadow-raised`              | ui: DropdownMenu ×2, Select content, SidebarTooltip                                                                                                                                                                                      |
| `shadow-lg`, `shadow-xl`                                                       | `shadow-overlay`             | ui: Dialog, Toast; web: Navbar mobile menu (`xl`), ConsentBanner, CommunityEvent, ContactForm ×2, `[locale]/error`, `not-found`, `global-error`; admin: `not-found`                                                                      |
| `-z-0`, `z-0`                                                                  | `z-base`                     | web: Header decorative layer, OurMissionCta background                                                                                                                                                                                   |
| `z-10`                                                                         | `z-raised`                   | web: Header content, OurMissionCta content; admin: rich-text toolbar, permission-matrix ×2                                                                                                                                               |
| `z-20`                                                                         | `z-sticky`                   | admin: entry-editor sticky header                                                                                                                                                                                                        |
| `z-40`, `z-50` (fixed chrome)                                                  | `z-fixed`                    | admin: mobile-nav; web: Navbar, ConsentBanner                                                                                                                                                                                            |
| `z-50` (Dialog backdrop / panel)                                               | `z-overlay` / `z-modal`      | ui: Dialog ×2                                                                                                                                                                                                                            |
| `z-50` (popovers)                                                              | `z-dropdown`                 | ui: DropdownMenu ×2, Select content, SidebarTooltip                                                                                                                                                                                      |
| `z-[60]`                                                                       | `z-banner`                   | web: PreviewBanner                                                                                                                                                                                                                       |
| `z-[100]`                                                                      | `z-toast`                    | ui: Toast viewport                                                                                                                                                                                                                       |
| `duration-300` / `500` / `700`                                                 | `duration-(--duration-normal | slower                                                                                                                                                                                                                                   | slowest)` | web: Navbar; BlogPostCard + SermonCard images; PhotoGrid ×4 |
| `animate-in`, `animate-out`, `slide-*`, `fade-*`, ConsentBanner `duration-500` | removed (dead)               | web: Navbar mobile menu, ConsentBanner; ui: Toast root                                                                                                                                                                                   |

Every relative order that holds today still holds: fixed chrome below dialogs, dialogs below
popovers (today by DOM order at equal `z-50`, now by value), the preview banner above popovers and
dialogs (60 > 50 today, 70 > 60 now), toasts above all. The only visible change is the website's
mobile menu shadow going from `xl` to `lg` (owner-accepted).

### AC 3: with reduce motion emulated, no entrance or scale animations and no CSS transition longer than 0.01s on web `/`, `/community`, `/predicas/[slug]` and admin dashboard and sermon editor

Three parts:

1. **Global CSS rule** in `packages/ui/src/base.css` (loaded by both apps after `tokens.css`, inside
   the existing `@layer base`). Base-layer `!important` beats every utility, including
   `[animation-delay:1s]`, because important declarations in an earlier layer win:

   ```css
   @media (prefers-reduced-motion: reduce) {
     /* .animate-spin is exempt: loading indicators keep turning (essential motion, owner 2026-12-11). */
     *:not(.animate-spin),
     *::before,
     *::after {
       animation-duration: 0.01ms !important;
       animation-iteration-count: 1 !important;
       animation-delay: 0s !important;
       transition-duration: 0.01ms !important;
       transition-delay: 0s !important;
       scroll-behavior: auto !important;
     }
   }
   ```

   The header highlight (`animate-highlight`, `forwards`, 1 s delay) therefore lands in its final
   highlighted state at once. Hover lifts and zooms (`hover:-translate-y-1`, `group-hover:scale-105`)
   change instantly instead of animating (see Assumptions). Toast swipe-to-dismiss keeps working: the
   toast follows the finger through `translate-x` with `transition-none` while moving, and only the
   snap-back after a cancelled swipe becomes instant.

2. **Framer Motion (web only)**, centralised in `apps/web/src/components/ui/motion/`:
   - `MotionScope` wraps `LazyMotion` in `<MotionConfig reducedMotion="user">`: every transform and
     scale animation (like-button tap and icon swap, audio-player icons, entrance slide) is instant
     under reduce motion.
   - New `entrance.ts` exports the entrance contract, so no component writes its own:

     ```ts
     export const ENTRANCE_HIDDEN = { opacity: 0, y: 20 } as const;
     export const ENTRANCE_SHOWN = { opacity: 1, y: 0 } as const;
     export const INSTANT = {
       duration: 0,
       delay: 0,
     } as const satisfies Transition;
     export interface EntranceOptions {
       /** "inView" (default) reveals on first scroll into view; "mount" reveals on load. */
       readonly trigger?: "inView" | "mount";
       readonly transition?: Transition;
     }
     export type EntranceProps = Pick<
       MotionProps,
       "initial" | "animate" | "whileInView" | "viewport" | "transition"
     >;
     /** `reduce` comes from `useReducedMotion()` (null on the server counts as false). */
     export function entranceProps(
       reduce: boolean | null,
       options?: EntranceOptions,
     ): EntranceProps;
     export function entranceVariants(
       reduce: boolean | null,
       options: { readonly staggerChildren: number },
     ): { readonly container: Variants; readonly item: Variants };
     ```

     Not reduced: exactly today's props (`initial` hidden, `whileInView` + `viewport={{ once: true }}`
     or `animate` shown, the caller's transition). Reduced: `initial` hidden, `animate` shown,
     `transition: INSTANT`, and no `whileInView`, so every entrance on the page, below the fold
     included, jumps to its final state as soon as the page hydrates; nothing fades or slides.
     `initial` stays the same in both branches on purpose: it is the only one of these props that
     reaches the server-rendered HTML, so the reduced branch causes no hydration mismatch (React
     would otherwise keep the server's `opacity: 0` and Framer would skip an "already at target"
     animation, leaving content invisible). `entranceVariants` does the same for the home hero's
     staggered children (`staggerChildren: 0` and `INSTANT` items when reduced). The module's
     `index.ts` also exports `entranceProps`, `entranceVariants` and the existing `useReducedMotion`.

   - Sites: `Header` (two mount entrances; the hook is called before the `variant` branch), `IconCard`,
     `BlogPostCard`, `SermonCard`, `OurMissionSection` (loop: one `useReducedMotion()` at the top,
     `entranceProps` per item), `OurMissionCta` (`entranceVariants`; its dead `transition: { duration: 0.6 }`
     key inside the variants object, which Framer treats as an unused variant label, is dropped).
     Durations: `0.4` → `MOTION_DURATIONS.slow`, LikeButton `0.15` → `MOTION_DURATIONS.fast`.
     Per-item delays (`index * 0.1` etc.) and `staggerChildren: 0.1` stay as written: they are
     choreography, not speeds, and are zeroed under reduce motion (Assumptions).

3. **Admin smooth scroll**: `apps/admin/src/components/content/error-summary.tsx` scrolls to a
   field with `behavior: "smooth"` (sermon editor validation). It uses
   `window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"`.

Admin has no Framer Motion; parts 1 and 3 cover the dashboard and sermon editor. The admin PDF
status card's `animate-spin` icons keep turning, like `Spinner`.

### AC 4: dialogs, dropdowns, selects and toasts stack correctly on both apps

The layer values above make it a property of the CSS: `z-toast` (100) > `z-banner` (70) >
`z-dropdown` (60) > `z-modal` = `z-overlay` (50) > `z-fixed` (40). Radix popper wrappers copy the
content's computed `z-index`, so `z-dropdown` on Select / DropdownMenu / Tooltip content reaches
their portal wrapper. Proven in the browser on both apps (QA notes) and pinned by unit tests on the
order.

### AC 5: `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local` green

Run from the worktree root after linking the main checkout's `apps/web/.env.local` (lessons,
ICR-157).

## Files

### Add

| File                                                    | Purpose                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/ui/src/layers.ts`                             | `ELEVATIONS`, `Z_LAYERS` (+ types)                                                                                                                                                                                                                                                                                                                     |
| `packages/ui/src/motion.ts`                             | `MOTION_DURATIONS` (+ type)                                                                                                                                                                                                                                                                                                                            |
| `packages/ui/src/reduced-motion.test.ts`                | Reads `base.css` text: the reduce block exists inside `@layer base`, excludes `.animate-spin`, sets the six declarations with `!important`, durations ≤ 0.01ms. Fails on old code: no such block. `// @vitest-environment node` (lesson ICR-241).                                                                                                      |
| `apps/web/src/components/ui/motion/entrance.ts`         | `entranceProps`, `entranceVariants`, `ENTRANCE_*`, `INSTANT`                                                                                                                                                                                                                                                                                           |
| `apps/web/src/components/ui/motion/entrance.test.ts`    | Pure-function cases: not reduced returns today's props per trigger; reduced (`true`) returns `animate` shown, `INSTANT`, no `whileInView`/`viewport`; `null` behaves as not reduced; `initial` identical in both branches (hydration guard); `entranceVariants` reduced has `staggerChildren: 0` and instant items. Fails on old code: module missing. |
| `apps/web/e2e/public/reduced-motion-and-layers.spec.ts` | Preview e2e (QA runs it; not in CI, like the other `e2e/public` specs). See Test plan.                                                                                                                                                                                                                                                                 |
| `.changeset/icr-249-elevation-layers-motion.md`         | `"@idcr/ui": minor`                                                                                                                                                                                                                                                                                                                                    |

### Change

| File                                                                                                                                                                                                                                                                                                                                     | Change                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/ui/src/tokens.css`                                                                                                                                                                                                                                                                                                             | Tokens and `@utility` blocks above; `--animate-highlight` uses `var(--ease-gentle)`                                                                                                                                                            |
| `packages/ui/src/base.css`                                                                                                                                                                                                                                                                                                               | Reduce-motion block inside `@layer base`                                                                                                                                                                                                       |
| `packages/ui/src/index.ts`                                                                                                                                                                                                                                                                                                               | Export `ELEVATIONS`, `Z_LAYERS`, `MOTION_DURATIONS` and their types                                                                                                                                                                            |
| `packages/ui/src/cn.ts`                                                                                                                                                                                                                                                                                                                  | `extendTailwindMerge` with elevations and layers                                                                                                                                                                                               |
| `packages/ui/src/components/{button,input,textarea,select,checkbox,card,dropdown-menu,sidebar,dialog,toast}/*.tsx`                                                                                                                                                                                                                       | Migration map; Toast root loses its dead `animate-*`/`fade-*`/`slide-*` classes                                                                                                                                                                |
| `apps/web/src/components/ui/motion/{MotionScope.tsx,index.ts}`                                                                                                                                                                                                                                                                           | `MotionConfig reducedMotion="user"`; new exports                                                                                                                                                                                               |
| `apps/web/src/components/{shared/header/Header,ui/icon-card/IconCard,features/blog-section/BlogPostCard,features/sermon-section/SermonCard,features/our-mission-section/OurMissionSection,features/our-mission-cta/OurMissionCta,features/blog-post-details/LikeButton}.tsx`                                                             | Entrance helper, duration tokens, shadows, layers                                                                                                                                                                                              |
| `apps/web/src/components/{features/component-cta/ComponentCta,features/community-event/CommunityEvent,features/contact-form/ContactForm,features/photo-grid/PhotoGrid,shared/navbar/Navbar,shared/preview-banner/PreviewBanner,shared/consent-banner/ConsentBanner}.tsx`, `apps/web/src/app/{[locale]/error,not-found,global-error}.tsx` | Migration map                                                                                                                                                                                                                                  |
| `apps/admin/src/components/{shell/mobile-nav,content/entry-editor,content/rich-text/toolbar,content/rich-text/rich-text-editor,content/verse-picker,content/error-summary}.tsx`, `apps/admin/src/app/[locale]/(app)/roles/permission-matrix.tsx`, `apps/admin/src/app/not-found.tsx`                                                     | Migration map; error-summary scroll behaviour                                                                                                                                                                                                  |
| `tasks/specs/design-system/styles.css`                                                                                                                                                                                                                                                                                                   | Mirror the new `:root` tokens (`--z-*`, `--duration-*`, `--ease-*`) verbatim                                                                                                                                                                   |
| `tasks/specs/design-system/foundations/foundations.html`                                                                                                                                                                                                                                                                                 | A light-section "Elevación, capas y movimiento" block whose swatches reference each new token as `var(--…)` in the existing `<div class="name">/<div class="val">` format (the coverage and value checks of `verify-artifacts.mjs` require it) |

### Tests changed, and how each fails on the old code

| Test                                                                                                                                                                       | New assertion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Old code                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---- | --------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `packages/ui/src/tokens.test.ts`                                                                                                                                           | `:root` has every `--z-<name>` equal to `Z_LAYERS[name]` and every `--duration-<k>` equal to `MOTION_DURATIONS[k] * 1000 + "ms"`, plus `--ease-standard`/`--ease-gentle`; `.dark` declares none of them; `@theme inline` `--shadow-card/raised/overlay` equal the Tailwind v4 sm/md/lg literals and the two `--default-transition-*` map to the tokens; a `@utility z-<name>` block with `z-index: var(--z-<name>)` exists for every layer; order: `dropdown > modal`, `overlay === modal`, `banner > dropdown`, `toast` is the strict maximum, `fixed < overlay`, `raised < sticky < fixed` | tokens absent                              |
| `packages/ui/src/cn.test.ts`                                                                                                                                               | `cn("shadow-card","shadow-overlay")` → `shadow-overlay`; `cn("shadow-card","shadow-black/20")` keeps both; `cn("z-modal","z-dropdown")` → `z-dropdown`; `cn("z-50","z-modal")` → `z-modal`                                                                                                                                                                                                                                                                                                                                                                                                   | first-but-one and last two fail (verified) |
| `packages/ui/src/index.test.ts`                                                                                                                                            | Barrel exports `ELEVATIONS`, `Z_LAYERS`, `MOTION_DURATIONS`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | missing                                    |
| `packages/ui/src/design-tokens.test.ts`, `apps/web/src/design-tokens.test.ts`, `apps/admin/src/design-tokens.test.ts`                                                      | Over every non-test `.ts`/`.tsx` under the tree's `src`: (a) `/(?<![\w-])(-?)z-(?!index\b)([\w.[\]()/%-]+)/g` matches only an empty sign and a name in `Z_LAYERS`; (b) `/(?<![\w-])shadow(?:-([\w.[\]()/%-]+))?(?![\w-])/g` matches only `card`/`raised`/`overlay`/`none`; (c) no `duration-` class other than `duration-(--duration-<MOTION_DURATIONS key>)`; (d) no `ease-[` class; (e) no `tw-animate-css` class (`animate-in`, `animate-out`, `(slide                                                                                                                                    | fade                                       | zoom | spin)-(in | out)…`). Allowlists come from the `@idcr/ui` exports, so the lists cannot drift. Each also asserts it scanned a non-empty file set. | `z-[60]`, `z-50`, `shadow-sm`, `duration-300`, `animate-in` … all hit |
| `apps/web/src/design-tokens.test.ts` (web only)                                                                                                                            | Outside `src/components/ui/motion/`: no `whileInView` and no `initial={{ opacity` (entrances go through `entranceProps`), and no Framer `duration:` numeric literal other than `0`                                                                                                                                                                                                                                                                                                                                                                                                           | Header, cards, LikeButton hit              |
| `apps/web/src/components/ui/motion/MotionScope.test.tsx`                                                                                                                   | A probe child reading `useContext(MotionConfigContext).reducedMotion` gets `"user"` inside `MotionScope`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | default `"never"`                          |
| `packages/ui/src/components/input/Input.test.tsx`                                                                                                                          | `shadow-card` instead of `shadow-sm`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | old class                                  |
| `apps/web/src/components/shared/preview-banner/PreviewBanner.test.tsx`                                                                                                     | `z-banner` instead of `z-[60]`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | old class                                  |
| `apps/web/src/components/{shared/header/Header,features/sermon-section/SermonCard,features/creed-section/CreedSection,features/sermon-details/SermonAudioPlayer}.test.tsx` | Their `vi.mock("@src/components/ui/motion")` factories add `entranceProps`/`entranceVariants`/`useReducedMotion` (spread `vi.importActual` for the pure helpers)                                                                                                                                                                                                                                                                                                                                                                                                                             | would throw on the missing export          |
| `apps/admin/src/components/content/error-summary.test.tsx` (add cases, or create it if absent)                                                                             | With `matchMedia` stubbed to match `(prefers-reduced-motion: reduce)`, `scrollIntoView` is called with `behavior: "auto"`; otherwise `"smooth"`                                                                                                                                                                                                                                                                                                                                                                                                                                              | always `"smooth"`                          |

## Test plan (how the criteria are proven)

1. **Unit / static (CI, `pnpm test:local`)**: the table above. The three source scans are the
   deterministic proof of AC 2 and of "every animation speed from a token".
2. **Built CSS (local, after `pnpm build:local`)**: grep each app's emitted CSS under
   `.next/static/css` for `.z-toast{z-index:var(--z-toast)}` (minified form), `--z-toast:100`,
   `.shadow-card` with the sm literal, `prefers-reduced-motion` with `.animate-spin` in the
   selector, and the absence of `.z-\[` / `.shadow-sm` / `.duration-300`.
3. **E2E on the PR preview** (`apps/web/e2e/public/reduced-motion-and-layers.spec.ts`, both
   locales where cheap, slugs discovered from `/predicas` and `/blog` and skipped when an environment
   has none, never clicks Like or submits a form):
   - Reduce motion: `page.emulateMedia({ reducedMotion: "reduce" })` before `goto` on `/`,
     `/community` and one `/predicas/<slug>`. **Without scrolling**, poll (≤ 1.5 s) until every
     element with an inline `opacity` style computes `opacity: 1` and `transform: none` (proves
     below-the-fold entrances are already final), then assert over all elements and their
     `::before`/`::after` that the largest `transitionDuration` and (for anything not `.animate-spin`
     with `animationName !== "none"`) `animationDuration` is ≤ 0.01 s, and that the header highlight
     span's computed `background-size` is `100% 100%`.
   - Control: the same page without emulation still has an element with computed
     `transitionDuration` ≥ 0.15 s (guards a rule that leaks outside the media query).
   - Layers: on a blog post (desktop viewport), open the share dialog; read computed z-index of the
     dialog panel (50), the toast viewport `ol` (100); inject a probe `<li>` into the real toast
     viewport and a probe `<div class="fixed z-dropdown">` over the dialog's centre; assert
     `document.elementFromPoint` at each probe's centre returns the probe (toast above dialog;
     dropdown layer above dialog). Probes need `pointer-events: auto`: an open modal dialog sets `none` on `body`. Remove the probes.
4. **Local smoke** before the PR: `pnpm --filter @idcr/web dev`, Chrome DevTools rendering panel
   "prefers-reduced-motion: reduce", look at `/` and `/community`.

## QA notes (AC 3 and AC 4, both apps)

Target: the PR previews (web `preview`, admin `previewAdmin`) and, after merge, staging (owner:
AC 4 on staging admin). No database writes anywhere; admin signs in through the warden ladder.

- **AC 3, web**: run the e2e spec above against the preview, plus a screenshot of `/` with reduce
  motion emulated taken immediately after load (hero copy and cards visible, highlight drawn).
- **AC 3, admin**: with `Emulation.setEmulatedMedia({ features: [{ name: "prefers-reduced-motion", value: "reduce" }] })`
  open the dashboard (`/es-AR`) and a sermon in the editor (open, no save). Run in the page:

  ```js
  (() => {
    const secs = (v) =>
      Math.max(
        ...v
          .split(",")
          .map((s) =>
            s.trim().endsWith("ms") ? parseFloat(s) / 1000 : parseFloat(s),
          ),
      );
    const bad = [];
    for (const el of document.querySelectorAll("*"))
      for (const pseudo of [null, "::before", "::after"]) {
        const cs = getComputedStyle(el, pseudo);
        if (secs(cs.transitionDuration) > 0.01)
          bad.push([
            "transition",
            el.tagName,
            el.className,
            cs.transitionDuration,
          ]);
        if (
          cs.animationName !== "none" &&
          !el.classList.contains("animate-spin") &&
          secs(cs.animationDuration) > 0.01
        )
          bad.push([
            "animation",
            el.tagName,
            el.className,
            cs.animationDuration,
          ]);
      }
    return bad;
  })();
  ```

  Expect `[]`. Hover a sidebar item and a button: the change is instant. If the sermon has a PDF
  in progress, its spinner still turns (exemption).

- **AC 4, web**: the e2e layers test, plus a screenshot of the share dialog with the toast probe on
  top. The real copy-link toast closes the dialog first, so it cannot show "toast above an open
  dialog"; the probe is the ICR-240-style live proof.
- **AC 4, admin**: open the sermon editor's media picker or verse picker (a dialog containing a
  Select), open the Select: `elementFromPoint` at an option's centre returns the option, and the
  option list's wrapper computes `z-index: 60` over the dialog's `50`; screenshot. Admin mounts no
  `Toaster`, so no toast can be triggered without a write: with the picker dialog open, append a
  probe element carrying the toast viewport's exact classes from `packages/ui/src/components/toast/Toast.tsx`
  (`fixed top-0 z-toast …`) with a visible size and `pointer-events: auto` (an open modal dialog sets
  `pointer-events: none` on `body`, which the probe would inherit and `elementFromPoint` would skip), assert it computes `z-index: 100` and is the
  topmost element at its centre, screenshot, remove it (owner answer 5, ICR-240 ruling).

## Assumptions

1. **Shadows are `@theme inline` literals, not `:root` variables, so they are not mirrored into
   `styles.css`.** Tailwind only parses a shadow's colours (and keeps `shadow-<colour>` working) when
   the theme value is literal; the emitted CSS is then byte-identical to today's `shadow-sm` (proven
   by compile). Dark mode is unchanged, so no `.dark` value is needed. The owner's mirroring answer
   covers new `:root` / `.dark` tokens, which are the layers, durations and easings. Source: owner
   answer 1 and the Tailwind box-shadow docs.
2. **Layer values keep today's numbers wherever they existed** (10, 20, 40, 50, 100) and the new
   gaps are minimal (dropdown 60, banner 70). Navbar and consent banner move from 50 to 40 (`fixed`),
   which changes no visible order: nothing sat between 40 and 50. Source: owner answer 2 (named
   layers, dropdown above modal, toast above banner) and ticket AC 4.
3. **The preview banner stays above dialogs and popovers**, as today (60 > 50). The owner placed only
   the toast above it. Source: `PreviewBanner.tsx` `z-[60]`, owner answer 2.
4. **`overlay` and `modal` share 50** so nested dialogs stack by DOM order as they do today.
5. **The spin exemption is the `animate-spin` class**, so the admin's spinning loader icons keep
   turning like `Spinner`; both are loading indicators. Source: owner answer 3 ("essential motion").
6. **Hover lifts and image zooms become instant under reduce motion, not removed.** An instant
   state change is not an animation, AC 3 measures transitions ≤ 0.01 s, and redesigning effects is
   out of scope. Source: ticket Scope.
7. **Entrance delays and the hero stagger stay as inline numbers** (choreography, not speed) and are
   zeroed under reduce motion. Durations are tokenised exactly (0.4 s gets its own `slow` step), so
   nothing changes feel. Source: owner "map to the nearest token without changing feel".
8. **Under reduce motion, scroll-triggered entrances resolve on page load**, not when scrolled into
   view, which is the plain reading of "render their final state at once". Source: owner answer 4.
9. **Dead `tw-animate-css` classes are deleted, not replaced.** They emit no CSS today, so deleting
   them changes no pixel; replacing them would be a new motion effect (out of scope).
10. **`--animate-highlight` (1 s) stays a named animation token**; only its easing moves to
    `--ease-gentle` (same `ease-in-out` curve).

## Documents to update

- `docs/architecture/design-system.md`: new §4b (tokens, layer order, reduce-motion rule and spinner
  exemption, website entrance rule, how to add a level); §2 mentions `layers.ts` / `motion.ts` next
  to `brand.ts`; §8 deviations: mobile-menu shadow `xl` → `overlay` (`lg`), navbar/consent banner
  `z-50` → `z-fixed` (40), popovers above dialogs by value rather than DOM order, and the
  `tw-animate-css` classes that never worked were removed.
- `docs/architecture/bundle-size.md` "The motion rule": `MotionScope` now includes
  `MotionConfig reducedMotion="user"`; entrances use `entranceProps` / `entranceVariants`; the
  example is updated.
- `tasks/specs/design-system/styles.css` and `foundations/foundations.html` (mirror and swatches).
- `.changeset/icr-249-elevation-layers-motion.md` (`@idcr/ui` minor).
- `tasks/lessons.md`: add the tailwind-merge lesson (a new theme name needs `extendTailwindMerge`,
  or `cn` treats `shadow-card` as a colour and drops it) if the implementation confirms it.

## Production steps

### At release time

None.

### Not at release time

None.
