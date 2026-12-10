import { Container } from "@src/components/ui/container";
import { SectionHeader } from "@src/components/ui/section-header";
import { Typography } from "@src/components/ui/typography";
import { useTranslations } from "next-intl";
import { cn } from "@idcr/ui";

import type { BlogPostView } from "@lib/content/types";
import { BlogPostCard } from "./BlogPostCard";

interface BlogSectionProps {
  readonly posts: BlogPostView[];
  readonly showHeader?: boolean;
}

export const BlogSection = ({ posts, showHeader = true }: BlogSectionProps) => {
  const t = useTranslations("Blog");

  return (
    <section className={cn("bg-background", showHeader ? "py-24" : "py-12")}>
      <Container>
        {showHeader && (
          <SectionHeader
            title={t("title")}
            description={
              <Typography
                component="p"
                variant="body1"
                className="text-muted-foreground text-lg"
              >
                {t("description")}
              </Typography>
            }
          />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {[...posts]
            .sort(
              (a, b) =>
                new Date(b.publishedDate).getTime() -
                new Date(a.publishedDate).getTime(),
            )
            .map((post, index) => (
              <BlogPostCard key={post.sys.id} post={post} index={index} />
            ))}
        </div>
      </Container>
    </section>
  );
};
