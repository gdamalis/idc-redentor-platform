import type { SectionView } from "@lib/content/types";
import { Typography } from "@src/components/ui/typography";
import { Link } from "@src/i18n/routing";

interface ComponentCtaProps {
  readonly content: SectionView;
}

export const ComponentCta = ({ content }: ComponentCtaProps) => {
  const queryParams = content?.urlParameters ? `?${content.urlParameters}` : "";
  const targetUrl = content?.targetPage?.slug
    ? `/${content.targetPage.slug}${queryParams}`
    : "#";

  return (
    <div className="bg-primary text-primary-foreground dark:bg-card dark:text-card-foreground dark:border-y dark:border-border">
      <div className="px-6 py-24 sm:px-6 sm:py-32 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <div>
            <Typography
              component="h2"
              variant="h2"
              className="text-3xl tracking-tight text-primary-foreground dark:text-card-foreground md:text-4xl"
            >
              {content?.headline}
            </Typography>
          </div>
          <div className="mt-10 flex items-center justify-center gap-x-6">
            <Link
              href={targetUrl}
              className="inline-flex items-center justify-center rounded-3xl px-5 py-2.5 max-md:min-h-11 pointer-coarse:min-h-11 text-sm font-semibold bg-background text-primary shadow-sm transition-colors hover:bg-background/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {content?.ctaText}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
