"use client";

import { ThemeProvider } from "@idcr/ui/theme";
import { useServerInsertedHTML } from "next/navigation";
import { useRef } from "react";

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
