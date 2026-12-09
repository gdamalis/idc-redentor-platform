import { shouldUseDraftMode } from "@lib/content/draft-mode";
import {
  getBlogPostPage,
  getLatestBlogPostPages,
} from "@lib/content/getBlogPostPages";
import { getCtaComponent } from "@lib/content/getCtaComponent";
import {
  buildArticleJsonLd,
  buildArticleMetadata,
  buildBreadcrumbJsonLd,
} from "@lib/metadata";
import BlogPostDetails from "@src/components/features/blog-post-details/BlogPostDetails";
import { ComponentCta } from "@src/components/features/component-cta";
import { JsonLd } from "@src/components/shared/json-ld";
import { getLikes } from "@src/service/like.service";
import { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";

type PostDetailsPageParams = {
  slug: string;
  locale: string;
};

type PostDetailsPageProps = Readonly<{
  params: Promise<PostDetailsPageParams>;
}>;

export async function generateMetadata({
  params,
}: PostDetailsPageProps): Promise<Metadata> {
  const { slug, locale } = await params;

  const isEnabled = await shouldUseDraftMode();
  const post = await getBlogPostPage(slug, locale, isEnabled);

  if (!post) {
    return {
      title: "Post not found",
    };
  }

  return buildArticleMetadata({
    post,
    locale,
    path: `blog/${post.slug}`,
  });
}

export default async function PostDetailsPage({
  params,
}: PostDetailsPageProps) {
  const { slug, locale } = await params;
  setRequestLocale(locale);
  const isEnabled = await shouldUseDraftMode();

  const post = await getBlogPostPage(slug, locale, isEnabled);

  if (!post) {
    return <div>Post not found</div>;
  }

  const latestPosts = await getLatestBlogPostPages(locale, {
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
  const likesOutcome = await getLikes(slug, visitorId);
  const likes = likesOutcome.ok
    ? { count: likesOutcome.count, hasLiked: likesOutcome.hasLiked }
    : undefined;

  const tCommon = await getTranslations({ locale, namespace: "common" });
  const jsonLd = buildArticleJsonLd(post, locale);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    [
      { name: tCommon("home"), path: "" },
      { name: tCommon("blog"), path: "blog" },
      {
        name: post.title?.trim() ? post.title : post.seoTitle,
        path: `blog/${post.slug}`,
      },
    ],
    locale,
  );

  return (
    <>
      <JsonLd data={jsonLd} />
      <JsonLd data={breadcrumbJsonLd} />
      <BlogPostDetails
        post={post}
        relatedPosts={latestPosts}
        locale={locale}
        likes={likes}
      />
      {contactCta && <ComponentCta content={contactCta} />}
    </>
  );
}
