import { shouldUseDraftMode } from "@lib/content/draft-mode";
import { getContentCollection } from "@lib/content/getContentCollection";
import { getCtaComponent } from "@lib/content/getCtaComponent";
import { getTextBlockComponent } from "@lib/content/getTextBlockComponent";
import { mapContentCollection } from "@lib/content/mapContentCollection";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@lib/metadata";
import { ComponentCta } from "@src/components/features/component-cta";
import { CreedSection } from "@src/components/features/creed-section";
import InfoCommunity from "@src/components/features/info-community/InfoCommunity";
import { OurMissionSection } from "@src/components/features/our-mission-section";
import { PhotoGrid } from "@src/components/features/photo-grid";
import { Header } from "@src/components/shared/header";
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
    machineName: "seo-community",
    locale,
    path: "community",
  });
}

export default async function CommunityPage({
  params,
}: Readonly<{
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("Community");
  const tCommon = await getTranslations({ locale, namespace: "common" });
  const isEnabled = await shouldUseDraftMode();
  const contactCta = await getCtaComponent(
    "connect-with-us",
    locale,
    isEnabled,
  );
  const infoCommunity = await getTextBlockComponent(
    "info-community",
    locale,
    isEnabled,
  );
  const ourCreedContent = await getContentCollection(
    "our-creed",
    locale,
    isEnabled,
  );
  const ourMissionCollection = await getContentCollection(
    "collection-our-mission",
    locale,
    isEnabled,
  );

  return (
    <main>
      <JsonLd
        data={buildBreadcrumbJsonLd(
          [
            { name: tCommon("home"), path: "" },
            { name: tCommon("community"), path: "community" },
          ],
          locale,
        )}
      />
      <Header
        titlePath="Community.header-title"
        variant="gradient"
        subtitle={t("header-subtitle")}
      />
      {infoCommunity?.imagesCollection?.items &&
        infoCommunity.imagesCollection.items.length > 0 && (
          <PhotoGrid
            images={infoCommunity.imagesCollection.items}
            caption={t("photo-grid-caption")}
          />
        )}
      {infoCommunity && <InfoCommunity content={infoCommunity} />}
      {ourCreedContent && (
        <CreedSection content={mapContentCollection(ourCreedContent)} />
      )}
      {ourMissionCollection && (
        <OurMissionSection
          content={mapContentCollection(ourMissionCollection)}
        />
      )}
      {contactCta && <ComponentCta content={contactCta} />}
    </main>
  );
}
