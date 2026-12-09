import { buildBreadcrumbJsonLd, buildPageMetadata } from "@lib/metadata";
import { JsonLd } from "@src/components/shared/json-ld";
import { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata({
  params,
}: Readonly<{
  params: Promise<{ locale: string }>;
}>): Promise<Metadata> {
  const { locale } = await params;
  return buildPageMetadata({
    machineName: "seo-who-is-jesus",
    locale,
    path: "who-is-jesus",
  });
}

export default async function WhoIsJesusPage({
  params,
}: Readonly<{
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const tCommon = await getTranslations({ locale, namespace: "common" });

  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd(
          [
            { name: tCommon("home"), path: "" },
            { name: tCommon("who-is-jesus"), path: "who-is-jesus" },
          ],
          locale,
        )}
      />
      <div>WhoIsJesusPage</div>
    </>
  );
}
