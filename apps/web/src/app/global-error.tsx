"use client";

import { LOGO } from "@idcr/ui";
import * as Sentry from "@sentry/nextjs";
import { Outfit, Playfair_Display } from "next/font/google";
import Image from "next/image";
import { ThemeProvider } from "next-themes";
import { useEffect } from "react";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
});

interface GlobalErrorProps {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    // Last-resort boundary: if the root layout itself failed, nothing else will
    // have reported this error, so send it to Sentry (ICR-117).
    Sentry.captureException(error);
    // Kept from ICR-111: Sentry is inert when no DSN is configured (e.g. local
    // dev), and this keeps the error visible there.
    console.error(error);
  }, [error]);

  return (
    <html lang="es-AR" suppressHydrationWarning>
      <body
        className={`${outfit.variable} ${playfairDisplay.variable} font-sans antialiased bg-background text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <div className="min-h-screen flex flex-col items-center justify-center text-center px-4 bg-background text-foreground">
            <div className="max-w-lg w-full p-8 rounded-xl border border-border bg-card text-card-foreground shadow-lg">
              <div className="flex justify-center mb-8">
                <Image
                  src={LOGO.default100}
                  className="block h-24 w-24 dark:hidden"
                  width={96}
                  height={96}
                  alt="Redentor church logo"
                  priority
                />
                <Image
                  src={LOGO.light100}
                  className="hidden h-24 w-24 dark:block"
                  width={96}
                  height={96}
                  alt="Redentor church logo"
                  priority
                />
              </div>
              <h1 className="font-serif text-4xl font-bold mb-4 text-card-foreground">
                Algo salió mal
              </h1>
              <p className="mb-8 text-lg text-muted-foreground">
                Tuvimos un problema al cargar esta página. Podés intentar de
                nuevo o volver al inicio.
              </p>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 max-md:min-h-11 pointer-coarse:min-h-11 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  Intentar de nuevo
                </button>
              </div>
            </div>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
