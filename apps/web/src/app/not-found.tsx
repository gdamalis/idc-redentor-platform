import { LOGO } from "@idcr/ui";
import { routing } from "@src/i18n/routing";
import { getLocale, getTranslations } from "next-intl/server";
import { Outfit, Playfair_Display } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { ThemeProvider } from "next-themes";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
});

export default async function NotFound() {
  const locale = await getLocale();
  const t = await getTranslations("notFound");

  return (
    <html lang={routing.defaultLocale} suppressHydrationWarning>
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
                {/* Light Mode Logo */}
                <Image
                  src={LOGO.default100}
                  className="block h-24 w-24 dark:hidden"
                  width={96}
                  height={96}
                  alt="Redentor church logo"
                  priority
                />
                {/* Dark Mode Logo */}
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
                {t("title")}
              </h1>
              <p className="mb-8 text-lg text-muted-foreground">
                {t("description")}
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link
                  key={locale}
                  href={`/${locale}`}
                  className="inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 max-md:min-h-11 pointer-coarse:min-h-11 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t("backToHome")}
                </Link>
              </div>
            </div>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
