import { shouldUseDraftMode } from "@lib/content/draft-mode";
import { getAllSermons } from "@lib/content/getSermons";
import { buildBreadcrumbJsonLd } from "@lib/metadata";
import { buildLocaleAlternates } from "@src/i18n/config";
import { SermonSection } from "@src/components/features/sermon-section";
import { Header } from "@src/components/shared/header";
import { JsonLd } from "@src/components/shared/json-ld";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata({
  params,
}: Readonly<{
  params: Promise<{ locale: string }>;
}>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Sermons" });
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;

  return {
    title: t("header-title"),
    description: t("header-subtitle"),
    alternates: {
      canonical: `${baseUrl}/${locale}/predicas`,
      languages: buildLocaleAlternates("predicas"),
    },
  };
}

export default async function PredicasPage({
  params,
}: Readonly<{
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "Sermons" });
  const tCommon = await getTranslations({ locale, namespace: "common" });
  const isEnabled = await shouldUseDraftMode();

  const sermons = await getAllSermons(locale, { isDraftMode: isEnabled });

  return (
    <main>
      <JsonLd
        data={buildBreadcrumbJsonLd(
          [
            { name: tCommon("home"), path: "" },
            { name: tCommon("sermons"), path: "predicas" },
          ],
          locale,
        )}
      />
      <Header
        titlePath="Sermons.header-title"
        variant="gradient"
        subtitle={t("header-subtitle")}
      />
      <SermonSection sermons={sermons} />
    </main>
  );
}
