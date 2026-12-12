import { fontVariables } from "@idcr/ui/fonts";
import { ThemeProvider } from "@idcr/ui/theme";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import { isDesignSystemCatalogEnabled } from "./catalog-enabled";

// The guard reads runtime env, so the route must never be prerendered at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Design system",
  robots: { index: false, follow: false },
};

export default function DesignSystemLayout({
  children,
}: {
  readonly children: React.ReactNode;
}) {
  if (!isDesignSystemCatalogEnabled()) {
    notFound();
  }

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${fontVariables} font-sans antialiased bg-background text-foreground`}
      >
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
