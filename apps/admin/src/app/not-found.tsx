import { Button, LOGO, PageHeader } from "@idcr/ui";
import { fontVariables } from "@idcr/ui/fonts";
import { ThemeProvider } from "@idcr/ui/theme";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import Link from "next/link";
import "./globals.css";

export default async function NotFound() {
  const locale = await getLocale();
  const t = await getTranslations("notFound");

  return (
    <html lang={locale} suppressHydrationWarning>
      <body className={`${fontVariables} font-sans antialiased`}>
        <ThemeProvider>
          <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
            <div className="max-w-lg rounded-lg p-8 shadow-overlay">
              <div className="mb-8 flex justify-center">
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
              <PageHeader
                title={t("title")}
                description={t("description")}
                align="center"
                className="mb-8"
              />
              <div className="flex flex-col justify-center gap-4 sm:flex-row">
                <Button asChild>
                  <Link key={locale} href={`/${locale}`}>
                    {t("backToHome")}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
