import { shouldUseDraftMode } from "@lib/content/draft-mode";
import { getLatestBlogPostPages } from "@lib/content/getBlogPostPages";
import { getCtaComponent } from "@lib/content/getCtaComponent";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@lib/metadata";
import { BlogSection } from "@src/components/features/blog-section";
import { ComponentCta } from "@src/components/features/component-cta";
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
  return buildPageMetadata({ machineName: "seo-blog", locale, path: "blog" });
}

export default async function BlogPage({
  params,
}: Readonly<{
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("Blog");
  const tCommon = await getTranslations({ locale, namespace: "common" });
  const isEnabled = await shouldUseDraftMode();

  const latestPosts = await getLatestBlogPostPages(locale, {
    isDraftMode: isEnabled,
  });
  const contactCta = await getCtaComponent(
    "connect-with-us",
    locale,
    isEnabled,
  );

  return (
    <main>
      <JsonLd
        data={buildBreadcrumbJsonLd(
          [
            { name: tCommon("home"), path: "" },
            { name: tCommon("blog"), path: "blog" },
          ],
          locale,
        )}
      />
      <Header
        titlePath="Blog.header-title"
        variant="gradient"
        subtitle={t("header-subtitle")}
      />
      <BlogSection posts={latestPosts} showHeader={false} />
      {contactCta && <ComponentCta content={contactCta} />}
    </main>
  );
}
