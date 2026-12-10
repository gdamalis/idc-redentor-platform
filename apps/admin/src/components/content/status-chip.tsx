import { Lock } from "lucide-react";
import type { ContentStatus } from "@idcr/content";
import { Badge, cn, type BadgeVariant } from "@idcr/ui";

const STATUS_VARIANT: Readonly<Record<ContentStatus, BadgeVariant>> = {
  draft: "warning",
  changed: "info",
  published: "success",
};

export interface StatusChipProps {
  readonly status: ContentStatus;
  readonly label: string;
  readonly className?: string;
}

/** Coloured dot + text chip (never colour alone — `F-editor-ux-decisions.md` §2.1). */
export function StatusChip({ status, label, className }: StatusChipProps) {
  return (
    <Badge variant={STATUS_VARIANT[status]} dot className={className}>
      <span>{label}</span>
    </Badge>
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
    <Badge variant="review" className={cn("px-2", className)}>
      {label}
    </Badge>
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
    <Badge
      variant="neutral"
      className={cn("gap-1 px-2 text-foreground", className)}
    >
      <Lock className="size-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </Badge>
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
    <Badge variant="warning" className={cn("px-2", className)}>
      {label}
    </Badge>
  );
}
