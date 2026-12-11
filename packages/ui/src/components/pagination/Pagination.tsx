import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "../../cn";
import { Button } from "../button";

export type PaginationItem = number | "ellipsis";

export interface PaginationLabels {
  readonly navigation: string;
  readonly previous: string;
  readonly next: string;
  readonly page: (page: number) => string;
}

export interface PaginationProps extends React.ComponentPropsWithoutRef<"nav"> {
  readonly page: number;
  readonly totalPages: number;
  readonly siblingCount?: number;
  readonly onPageChange?: (page: number) => void;
  readonly getPageHref?: (page: number) => string;
  readonly labels: PaginationLabels;
  /**
   * Element used for page links when `getPageHref` is set (default `"a"`).
   * Pass a router link to keep paging a client navigation.
   */
  readonly linkComponent?: React.ElementType;
}

function range(start: number, end: number): number[] {
  const out: number[] = [];
  for (let i = start; i <= end; i += 1) {
    out.push(i);
  }
  return out;
}

export function getPaginationRange(
  page: number,
  totalPages: number,
  siblingCount = 1,
): PaginationItem[] {
  if (totalPages <= 0) return [];

  const siblings = Math.max(0, siblingCount);
  const current = Math.max(1, Math.min(page, totalPages));
  const totalSlots = siblings * 2 + 5;

  if (totalPages <= totalSlots) {
    return range(1, totalPages);
  }

  const leftSibling = Math.max(current - siblings, 1);
  const rightSibling = Math.min(current + siblings, totalPages);

  const showLeftEllipsis = leftSibling > 2;
  const showRightEllipsis = rightSibling < totalPages - 1;

  if (!showLeftEllipsis && showRightEllipsis) {
    const leftCount = 3 + 2 * siblings;
    return [...range(1, leftCount), "ellipsis", totalPages];
  }

  if (showLeftEllipsis && !showRightEllipsis) {
    const rightCount = 3 + 2 * siblings;
    return [1, "ellipsis", ...range(totalPages - rightCount + 1, totalPages)];
  }

  return [
    1,
    "ellipsis",
    ...range(leftSibling, rightSibling),
    "ellipsis",
    totalPages,
  ];
}

const Pagination = React.forwardRef<HTMLElement, PaginationProps>(
  (
    {
      page,
      totalPages,
      siblingCount = 1,
      onPageChange,
      getPageHref,
      labels,
      linkComponent: LinkComponent = "a",
      className,
      ...props
    },
    ref,
  ) => {
    if (totalPages <= 1) return null;

    const current = Math.max(1, Math.min(page, totalPages));
    const items = getPaginationRange(current, totalPages, siblingCount);
    const isPrevDisabled = current <= 1;
    const isNextDisabled = current >= totalPages;

    return (
      <nav
        ref={ref}
        aria-label={labels.navigation}
        className={cn("flex items-center justify-center", className)}
        {...props}
      >
        <ul className="flex flex-wrap items-center gap-1.5">
          <li>
            {!isPrevDisabled && getPageHref ? (
              <Button asChild variant="outline" size="icon">
                <LinkComponent
                  href={getPageHref(current - 1)}
                  aria-label={labels.previous}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </LinkComponent>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={isPrevDisabled}
                aria-label={labels.previous}
                onClick={
                  isPrevDisabled ? undefined : () => onPageChange?.(current - 1)
                }
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
            )}
          </li>

          {items.map((item, idx) => {
            if (item === "ellipsis") {
              return (
                <li key={`ellipsis-${idx}`}>
                  <span
                    aria-hidden="true"
                    className="inline-flex size-9 select-none items-center justify-center text-sm text-muted-foreground"
                  >
                    &hellip;
                  </span>
                </li>
              );
            }

            const isActive = item === current;
            const variant = isActive ? "default" : "outline";

            return (
              <li key={item}>
                {getPageHref ? (
                  <Button asChild variant={variant} size="icon">
                    <LinkComponent
                      href={getPageHref(item)}
                      aria-label={labels.page(item)}
                      aria-current={isActive ? "page" : undefined}
                    >
                      {item}
                    </LinkComponent>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant={variant}
                    size="icon"
                    aria-label={labels.page(item)}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => onPageChange?.(item)}
                  >
                    {item}
                  </Button>
                )}
              </li>
            );
          })}

          <li>
            {!isNextDisabled && getPageHref ? (
              <Button asChild variant="outline" size="icon">
                <LinkComponent
                  href={getPageHref(current + 1)}
                  aria-label={labels.next}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </LinkComponent>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={isNextDisabled}
                aria-label={labels.next}
                onClick={
                  isNextDisabled ? undefined : () => onPageChange?.(current + 1)
                }
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            )}
          </li>
        </ul>
      </nav>
    );
  },
);
Pagination.displayName = "Pagination";

export { Pagination };
