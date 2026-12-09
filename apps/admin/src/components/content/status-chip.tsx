import { Lock } from "lucide-react";
import type { ContentStatus } from "@idcr/content";
import { cn } from "@idcr/ui";

// Semantic feedback tokens (`@idcr/ui` tokens.css, design-system.md §3d): they
// switch with `.dark` on their own. The dot uses the fg token, which already
// clears 4.5:1 on its wash.
const STATUS_STYLES: Readonly<
  Record<ContentStatus, { readonly pill: string; readonly dot: string }>
> = {
  draft: {
    pill: "border-warning-border bg-warning-bg text-warning-fg",
    dot: "bg-warning-fg",
  },
  changed: {
    pill: "border-info-border bg-info-bg text-info-fg",
    dot: "bg-info-fg",
  },
  published: {
    pill: "border-success-border bg-success-bg text-success-fg",
    dot: "bg-success-fg",
  },
};

export interface StatusChipProps {
  readonly status: ContentStatus;
  readonly label: string;
  readonly className?: string;
}

/** Coloured dot + text chip (never colour alone — `F-editor-ux-decisions.md` §2.1). */
export function StatusChip({ status, label, className }: StatusChipProps) {
  const style = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
        style.pill,
        className,
      )}
    >
      <span
        className={cn("size-2 shrink-0 rounded-full", style.dot)}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

export function NeedsReviewChip({
  label,
  className,
}: {
  readonly label: string;
  readonly className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border border-review-border bg-review-bg px-2 py-0.5 text-xs font-medium text-review-fg",
        className,
      )}
    >
      {label}
    </span>
  );
}

export function ProtectedChip({
  label,
  className,
}: {
  readonly label: string;
  readonly className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground",
        className,
      )}
    >
      <Lock className="size-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function MissingEnChip({
  label,
  className,
}: {
  readonly label: string;
  readonly className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border border-warning-border bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning-fg",
        className,
      )}
    >
      {label}
    </span>
  );
}
