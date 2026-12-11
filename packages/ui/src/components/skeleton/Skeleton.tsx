import * as React from "react";

import { cn } from "../../cn";

export type SkeletonProps = React.ComponentPropsWithoutRef<"div">;

/**
 * A pulsing placeholder block. Decorative: the loading region that hosts it
 * carries the accessible status. Under reduce motion the base.css rule stops
 * the pulse, so it renders static.
 */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  );
}
