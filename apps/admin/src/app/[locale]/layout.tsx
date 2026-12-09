import { ServiceWorkerRegister } from "@src/components/pwa/service-worker-register";
import { ThemeProvider } from "@src/components/theme/theme-provider";
import { routing } from "@src/i18n/routing";
import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { Outfit, Playfair_Display } from "next/font/google";
import { notFound } from "next/navigation";
import "../globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0059b3" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
};

export const metadata: Metadata = {
  // Guarded, not defaulted: NEXT_PUBLIC_ADMIN_BASE_URL is unset until ICR-141
  // provisions the Vercel project env. `new URL(undefined)` throws at build time,
  // so metadataBase is simply omitted when the env is absent (AC8: the scaffold
  // must build green with no Firebase/Mongo/base-url env set).
  ...(process.env.NEXT_PUBLIC_ADMIN_BASE_URL
    ? { metadataBase: new URL(process.env.NEXT_PUBLIC_ADMIN_BASE_URL) }
    : {}),
  title: {
    template: "%s | Ministry Admin Panel",
    default: "Ministry Admin Panel",
  },
  description: "Internal ministry admin panel for Iglesia de Cristo Redentor.",
  appleWebApp: {
    capable: true,
    title: "IDCR Admin",
    statusBarStyle: "default",
  },
  icons: {
    apple: [
      {
        url: "/assets/img/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  // Next.js 16.2.11 renders only `mobile-web-app-capable` from `appleWebApp.capable`;
  // emitting `apple-mobile-web-app-capable` explicitly preserves iOS Safari standalone mode.
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  readonly children: React.ReactNode;
  readonly params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const messages = await getMessages();

  return (
    <html lang={locale} suppressHydrationWarning>
      <body
        className={`${outfit.variable} ${playfairDisplay.variable} font-sans antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <NextIntlClientProvider messages={messages}>
            <ServiceWorkerRegister />
            {children}
          </NextIntlClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
