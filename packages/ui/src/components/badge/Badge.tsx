import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../../cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
  {
    variants: {
      variant: {
        active: "border-transparent bg-status-active-bg text-status-active-fg",
        occasional: "border-transparent bg-status-occ-bg text-status-occ-fg",
        inactive:
          "border-transparent bg-status-inactive-bg text-status-inactive-fg",
        gold: "border-gold/40 bg-gold/12 text-status-occ-fg dark:bg-gold/15 dark:text-gold",
        info: "border-info-border bg-info-bg text-info-fg",
        warning: "border-warning-border bg-warning-bg text-warning-fg",
        success: "border-success-border bg-success-bg text-success-fg",
        review: "border-review-border bg-review-bg text-review-fg",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground",
        neutral: "border-border bg-muted text-status-inactive-fg",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export type BadgeVariant = NonNullable<
  VariantProps<typeof badgeVariants>["variant"]
>;

const DOT_CLASSES: Readonly<Record<BadgeVariant, string>> = {
  active: "bg-status-active-fg",
  occasional: "bg-status-occ-fg",
  inactive: "bg-status-inactive-fg",
  gold: "bg-status-occ-fg dark:bg-gold",
  info: "bg-info-fg",
  warning: "bg-warning-fg",
  success: "bg-success-fg",
  review: "bg-review-fg",
  destructive: "bg-destructive-foreground",
  neutral: "bg-status-inactive-fg",
};

export interface BadgeProps
  extends
    React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  readonly dot?: boolean;
}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant, dot = false, children, ...props }, ref) => {
    const resolvedVariant: BadgeVariant = variant ?? "neutral";
    return (
      <span
        ref={ref}
        className={cn(badgeVariants({ variant: resolvedVariant }), className)}
        {...props}
      >
        {dot && (
          <span
            className={cn(
              "size-2 shrink-0 rounded-full",
              DOT_CLASSES[resolvedVariant],
            )}
            aria-hidden="true"
          />
        )}
        {children}
      </span>
    );
  },
);
Badge.displayName = "Badge";

export { Badge, badgeVariants };
