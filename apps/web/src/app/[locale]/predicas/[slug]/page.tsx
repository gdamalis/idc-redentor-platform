import { shouldUseDraftMode } from "@lib/content/draft-mode";
import { getSermon, getLatestSermons } from "@lib/content/getSermons";
import { getCtaComponent } from "@lib/content/getCtaComponent";
import { buildBreadcrumbJsonLd } from "@lib/metadata";
import { buildSermonMetadata, buildSermonJsonLd } from "@lib/sermonMetadata";
import { SermonDetails } from "@src/components/features/sermon-details";
import { ComponentCta } from "@src/components/features/component-cta";
import { JsonLd } from "@src/components/shared/json-ld";
import { getLikes } from "@src/service/like.service";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

type SermonDetailsPageParams = {
  slug: string;
  locale: string;
};

type SermonDetailsPageProps = Readonly<{
  params: Promise<SermonDetailsPageParams>;
}>;

export async function generateMetadata({
  params,
}: SermonDetailsPageProps): Promise<Metadata> {
  const { slug, locale } = await params;

  const isEnabled = await shouldUseDraftMode();
  const sermon = await getSermon(slug, locale, isEnabled);

  if (!sermon) {
    notFound();
  }

  return buildSermonMetadata({
    sermon,
    locale,
    path: `predicas/${sermon.slug}`,
  });
}

export default async function SermonDetailsPage({
  params,
}: SermonDetailsPageProps) {
  const { slug, locale } = await params;
  setRequestLocale(locale);
  const isEnabled = await shouldUseDraftMode();

  const sermon = await getSermon(slug, locale, isEnabled);

  if (!sermon) {
    notFound();
  }

  const relatedSermons = await getLatestSermons(locale, {
    slug,
    isDraftMode: isEnabled,
  });

  const contactCta = await getCtaComponent(
    "connect-with-us",
    locale,
    isEnabled,
  );

  const cookieStore = await cookies();
  const visitorId = cookieStore.get("_visitor_id")?.value;
  const likeKey = `predicas/${slug}`;
  const likesOutcome = await getLikes(likeKey, visitorId);
  const likes = likesOutcome.ok
    ? { count: likesOutcome.count, hasLiked: likesOutcome.hasLiked }
    : undefined;

  const tCommon = await getTranslations({ locale, namespace: "common" });
  const jsonLd = buildSermonJsonLd(sermon, locale);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    [
      { name: tCommon("home"), path: "" },
      { name: tCommon("sermons"), path: "predicas" },
      {
        name: sermon.title?.trim() ? sermon.title : sermon.seoTitle,
        path: `predicas/${sermon.slug}`,
      },
    ],
    locale,
  );

  return (
    <>
      <JsonLd data={jsonLd} />
      <JsonLd data={breadcrumbJsonLd} />
      <SermonDetails
        sermon={sermon}
        relatedSermons={relatedSermons}
        locale={locale}
        likes={likes}
      />
      {contactCta && <ComponentCta content={contactCta} />}
    </>
  );
}
