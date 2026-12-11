"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

export interface ThemeProviderProps {
  readonly children: React.ReactNode;
}

// The settings are fixed here on purpose: no prop pass-through, so the two apps
// cannot drift (class strategy, system default, no transition flash on switch).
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
