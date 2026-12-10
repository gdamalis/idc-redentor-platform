import type { ReactNode } from "react";
import { cn } from "@idcr/ui";
import { Typography } from "@src/components/ui/typography";

export interface SectionHeaderProps {
  readonly title: string;
  readonly description?: ReactNode;
  /** Semantic heading element (defaults to h2 for page sections) */
  readonly headingAs?: "h1" | "h2" | "h3";
  readonly className?: string;
}

export const SectionHeader = ({
  title,
  description,
  headingAs = "h2",
  className,
}: SectionHeaderProps) => (
  <div className={cn("text-center max-w-3xl mx-auto mb-16", className)}>
    <Typography component={headingAs} variant="h1" className="mb-4">
      {title}
    </Typography>
    <div className="h-1 w-20 bg-primary mx-auto rounded-full mb-6" />
    {description}
  </div>
);
