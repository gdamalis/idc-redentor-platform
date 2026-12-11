import { Typography } from "@src/components/ui/typography";
import type { BlogPostView } from "@lib/content/types";
import Image from "next/image";
import { Divider } from "@src/components/ui/divider";
import { formatDate } from "@src/utils/formatDate";
import { RelatedArticleLink } from "./RelatedArticleLink";

interface RelatedArticlesProps {
  readonly posts: BlogPostView[];
  readonly locale: string;
  readonly sourceSlug: string;
}

export function RelatedArticles({
  posts,
  locale,
  sourceSlug,
}: RelatedArticlesProps) {
  if (!posts || posts.length === 0) {
    return null;
  }

  return (
    <div className="max-w-2xl pt-8">
      <div className="grid gap-4">
        {posts.map((post) => (
          <div key={post.sys.id} className="flex relative w-full">
            <div className="w-full">
              <Divider className="my-6" />
              <RelatedArticleLink
                href={`/blog/${post.slug}`}
                sourceArticle={sourceSlug}
                targetArticle={post.slug}
                targetArticleTitle={post.title}
              >
                <article className="grid grid-cols-[minmax(0,1fr)_82px] md:grid-cols-[minmax(0,1fr)_160px] gap-8">
                  <div className="flex flex-col gap-2 relative">
                    <Typography component="p" variant="h4">
                      {post.title}
                    </Typography>
                    {post.subtitle && (
                      <Typography component="p" variant="body2">
                        {post.subtitle}
                      </Typography>
                    )}
                    <div className="flex flex-wrap items-center gap-y-1 gap-x-2 overflow-hidden text-sm leading-6 text-muted-foreground">
                      <time
                        dateTime={post.publishedDate}
                        className="uppercase text-xs"
                      >
                        {formatDate(post.publishedDate, locale)}
                      </time>
                      {post.author && (
                        <>
                          <svg
                            viewBox="0 0 2 2"
                            aria-hidden="true"
                            className="-ml-0.5 h-0.5 w-0.5 flex-none fill-muted-foreground"
                          >
                            <circle r={1} cx={1} cy={1} />
                          </svg>
                          <div className="flex gap-x-2">
                            <Typography
                              component="p"
                              variant="caption"
                              className="text-muted-foreground uppercase self-center"
                            >
                              {post.author.name}
                            </Typography>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  {post.featuredImage && (
                    <div>
                      <Image
                        alt={post.featuredImage.title}
                        src={post.featuredImage.url}
                        width={780}
                        height={780}
                        className="h-auto md:h-full md:w-full rounded-md"
                      />
                    </div>
                  )}
                </article>
              </RelatedArticleLink>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
