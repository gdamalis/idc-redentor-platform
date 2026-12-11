import { Outfit, Playfair_Display } from "next/font/google";

// The only `next/font/google` calls in the repo. Both apps import these objects
// from `@idcr/ui/fonts` (a subpath, never the root barrel, which stays free of
// `next/*`). The variable names are read by `tokens.css` (--font-sans/--font-serif).
// See docs/architecture/monorepo-packages.md.
export const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

export const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
});

/** Both font CSS variable classes, for the root `<body>` className. */
export const fontVariables = `${outfit.variable} ${playfairDisplay.variable}`;
