import * as React from "react";

import { cn } from "../../cn";

export interface EmptyStateProps {
  /** Decorative; wrapped `aria-hidden`. */
  readonly icon?: React.ReactNode;
  readonly title?: React.ReactNode;
  /** Defaults to `p` so lists gain no extra outline entries. */
  readonly titleAs?: "h2" | "h3" | "p";
  readonly description: React.ReactNode;
  readonly action?: React.ReactNode;
  /** `sm` sits inside fields, pickers and side panels. */
  readonly size?: "default" | "sm";
  readonly className?: string;
}

/** The shared "nothing here yet" block. Server-safe: no client code. */
export function EmptyState({
  icon,
  title,
  titleAs: TitleTag = "p",
  description,
  action,
  size = "default",
  className,
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center justify-center rounded-md border border-dashed border-border text-center",
        size === "sm" ? "gap-2 px-4 py-6" : "gap-3 px-6 py-12",
        className,
      )}
    >
      {icon ? (
        <div aria-hidden="true" className="text-muted-foreground">
          {icon}
        </div>
      ) : null}
      {title ? (
        <TitleTag className="text-sm font-semibold text-foreground">
          {title}
        </TitleTag>
      ) : null}
      <div className="max-w-md text-sm text-muted-foreground">
        {description}
      </div>
      {action}
    </div>
  );
}
