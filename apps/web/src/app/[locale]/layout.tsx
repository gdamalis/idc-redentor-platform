import { shouldUseDraftMode } from "@lib/content/draft-mode";
import { getFooter } from "@lib/content/getFooter";
import { getNavigationMenu } from "@lib/content/getNavigationMenu";
import { getSingleEmailForm } from "@lib/content/getSingleEmailForm";
import { buildOrganizationJsonLd, DEFAULT_OG_IMAGE } from "@lib/metadata";
import { ConsentBanner } from "@src/components/shared/consent-banner/ConsentBanner";
import { Footer } from "@src/components/shared/footer";
import { JsonLd } from "@src/components/shared/json-ld";
import { NavbarWrapper } from "@src/components/shared/navbar";
import { PreviewBanner } from "@src/components/shared/preview-banner";
import { SubscribeBanner } from "@src/components/shared/subscribe-banner";
import { Toaster } from "@src/components/ui/toaster";
import { routing } from "@src/i18n/routing";
import { isAlwaysDraftEnvironment } from "@src/lib/draft-headers";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { GoogleTagManager } from "@next/third-parties/google";
import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { Outfit, Playfair_Display } from "next/font/google";
import Script from "next/script";
import { ThemeProvider } from "next-themes";
import { notFound } from "next/navigation";
import "../globals.css";

const consentDefaultScript = `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}

var consent = null;
try { consent = localStorage.getItem('analytics-consent'); } catch(e) {}

gtag('consent', 'default', {
  'analytics_storage': consent === 'granted' ? 'granted' : 'denied',
  'ad_storage': 'denied',
  'ad_user_data': 'denied',
  'ad_personalization': 'denied',
  'wait_for_update': 500
});
`;

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
});

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0059b3" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
};

export const metadata: Metadata = {
  ...(process.env.NEXT_PUBLIC_BASE_URL
    ? { metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL) }
    : {}),
  title: {
    template: "%s | Iglesia de Cristo Redentor",
    default: "Iglesia de Cristo Redentor",
  },
  description:
    "Iglesia de Cristo Redentor - Comunidad cristiana reformada en Buenos Aires.",
  openGraph: {
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
  },
  appleWebApp: {
    capable: true,
    title: "IDC Redentor",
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

  const isEnabled = await shouldUseDraftMode();
  const isAlwaysDraftEnv = isAlwaysDraftEnvironment();
  const navMenu = await getNavigationMenu("main-menu", locale, isEnabled);
  const footerContent = await getFooter(locale, isEnabled);
  const subscribeContent = await getSingleEmailForm(
    "single-email-subscribe",
    locale,
    isEnabled,
  );

  const messages = await getMessages();

  return (
    <html lang={locale} suppressHydrationWarning>
      <body
        className={`${outfit.variable} ${playfairDisplay.variable} font-sans antialiased`}
      >
        <Script
          id="consent-defaults"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: consentDefaultScript }}
        />
        <JsonLd data={buildOrganizationJsonLd(locale)} />
        <GoogleTagManager gtmId={process.env.NEXT_PUBLIC_GTM_ID!} />
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <NextIntlClientProvider messages={messages}>
            {isEnabled && <PreviewBanner isAlwaysDraftEnv={isAlwaysDraftEnv} />}
            <NavbarWrapper
              menuItems={navMenu ?? []}
              hasPreviewBanner={isEnabled}
            />
            {children}
            {subscribeContent && <SubscribeBanner content={subscribeContent} />}
            <Footer content={footerContent} />
            <ConsentBanner />
            <Toaster />
          </NextIntlClientProvider>
          <SpeedInsights />
          <Analytics />
        </ThemeProvider>
      </body>
    </html>
  );
}
