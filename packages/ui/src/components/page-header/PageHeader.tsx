import * as React from "react";

import { cn } from "../../cn";
import { Typography } from "../typography";

export interface PageHeaderProps {
  /** Always rendered as the page's one `<h1>`. */
  readonly title: React.ReactNode;
  readonly description?: React.ReactNode;
  /** Right side on sm+ (lg+ when compact), stacked below the text before that. */
  readonly actions?: React.ReactNode;
  /** Back link above the title (inline before it when compact). */
  readonly breadcrumb?: React.ReactNode;
  /** Chips on the title's line. */
  readonly titleAddon?: React.ReactNode;
  /** `compact` is the sticky editor bar title. */
  readonly size?: "default" | "compact";
  /** `center` is for sign-in, no-access, 403 and 404 pages. */
  readonly align?: "start" | "center";
  readonly className?: string;
}

/**
 * The shared page title block (docs/architecture/design-system.md §4). A
 * `div`, not a `header`, so a page never gains a second banner landmark.
 * Server-safe: no client code.
 */
export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
  titleAddon,
  size = "default",
  align = "start",
  className,
}: PageHeaderProps) {
  const isCompact = size === "compact";
  const isCentered = align === "center";

  return (
    <div
      data-slot="page-header"
      className={cn(
        "flex gap-3",
        isCentered
          ? "flex-col items-center text-center"
          : isCompact
            ? "flex-col lg:flex-row lg:items-start lg:justify-between"
            : "flex-col sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
    >
      <div
        className={cn(
          "flex min-w-0 flex-col gap-1",
          isCentered && "items-center",
        )}
      >
        {breadcrumb && !isCompact ? (
          <div className="text-sm">{breadcrumb}</div>
        ) : null}
        <div
          className={cn(
            "flex min-w-0 items-center gap-2",
            isCentered && "justify-center",
          )}
        >
          {breadcrumb && isCompact ? (
            <div className="flex shrink-0 items-center gap-2 text-sm">
              {breadcrumb}
            </div>
          ) : null}
          <Typography
            component="h1"
            variant={isCompact ? "h4" : "h3"}
            className={
              isCompact
                ? "min-w-0 break-words font-serif line-clamp-2"
                : undefined
            }
            title={isCompact && typeof title === "string" ? title : undefined}
          >
            {title}
          </Typography>
          {titleAddon}
        </div>
        {description ? (
          <div className="font-sans text-sm text-muted-foreground">
            {description}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div
          className={cn(
            "flex flex-wrap items-center gap-2",
            isCentered && "justify-center",
          )}
        >
          {actions}
        </div>
      ) : null}
    </div>
  );
}
