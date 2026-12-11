"use client";

import type { ComponentType, ReactNode } from "react";
import { MotionScope, m } from "@src/components/ui/motion";
import { cn } from "@idcr/ui";
import { Typography } from "@src/components/ui/typography";

export interface IconCardProps {
  /** Icon component (Lucide or any SVG component) */
  readonly icon: ComponentType<{ className?: string }>;
  /** Card title */
  readonly title: string;
  /** Semantic heading element (defaults to h3 under a section h2) */
  readonly headingAs?: "h2" | "h3" | "h4";
  /** Main content area — supports plain text or rich-text React nodes */
  readonly children: ReactNode;
  /** Optional bottom slot rendered below children (e.g., bible verse, CTA) */
  readonly footer?: ReactNode;
  /** Index for staggered scroll-triggered animation delay */
  readonly index?: number;
  /** Additional class names for the root element */
  readonly className?: string;
}

export const IconCard = ({
  icon: Icon,
  title,
  headingAs = "h3",
  children,
  footer,
  index = 0,
  className,
}: IconCardProps) => {
  return (
    <MotionScope>
      <m.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ delay: index * 0.15 }}
        className={cn(
          "bg-card text-card-foreground p-8 rounded-2xl border border-border shadow-sm hover:shadow-md transition-all hover:-translate-y-1 group",
          className,
        )}
      >
        <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-6 text-primary group-hover:scale-110 transition-transform">
          <Icon className="w-6 h-6" aria-hidden="true" />
        </div>

        <Typography
          component={headingAs}
          variant="h3"
          className="text-2xl mb-3 text-card-foreground"
        >
          {title}
        </Typography>

        {children}

        {footer}
      </m.div>
    </MotionScope>
  );
};
