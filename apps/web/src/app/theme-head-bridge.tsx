"use client";

import { ThemeProvider } from "@idcr/ui/theme";
import { useServerInsertedHTML } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

interface PreCommitHtmlTheme {
  readonly themeClass: "dark" | "light" | null;
  readonly colorScheme: string;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

// Registers @idcr/ui/theme's pre-hydration inline <script> in the server-inserted
// head stream so Next.js 16 <html id="__next_error__"> recovery shells (notFound()
// and root layout crashes) apply the theme before first paint.
export function ThemeHeadBridge() {
  const hasInserted = useRef(false);

  useServerInsertedHTML(() => {
    if (hasInserted.current) {
      return null;
    }
    hasInserted.current = true;
    return <ThemeProvider>{null}</ThemeProvider>;
  });

  return null;
}

// When Next.js recovers `<html id="__next_error__">` via `createRoot(document)`,
// React 19's `acquireSingletonInstance("html")` clears every attribute on
// `document.documentElement` during commit mutation before passive `useEffect`
// (where `ThemeProvider` runs) fires after paint. Snapshotting the pre-paint
// theme applied by `ThemeHeadBridge` during initial render and restoring it in
// `useLayoutEffect` closes that commit-to-paint flash synchronously.
export function PreserveHtmlTheme() {
  const [preCommitTheme] = useState<PreCommitHtmlTheme | null>(() => {
    if (typeof document === "undefined") {
      return null;
    }
    const root = document.documentElement;
    const themeClass = root.classList.contains("dark")
      ? "dark"
      : root.classList.contains("light")
        ? "light"
        : null;
    const colorScheme = root.style.colorScheme;
    if (!themeClass && !colorScheme) {
      return null;
    }
    return { themeClass, colorScheme };
  });

  useIsomorphicLayoutEffect(() => {
    if (!preCommitTheme) {
      return;
    }
    const root = document.documentElement;
    if (
      preCommitTheme.themeClass &&
      !root.classList.contains("dark") &&
      !root.classList.contains("light")
    ) {
      root.classList.add(preCommitTheme.themeClass);
    }
    if (preCommitTheme.colorScheme && !root.style.colorScheme) {
      root.style.colorScheme = preCommitTheme.colorScheme;
    }
  }, [preCommitTheme]);

  return null;
}
