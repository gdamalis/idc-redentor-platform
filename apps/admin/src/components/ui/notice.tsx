import * as React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@idcr/ui";

export type NoticeVariant = "info" | "warning" | "error" | "success";

export interface NoticeProps
  extends Omit<React.ComponentPropsWithoutRef<"div">, "title"> {
  readonly variant?: NoticeVariant;
  readonly title?: React.ReactNode;
  readonly actions?: React.ReactNode;
}

// Semantic feedback tokens (`@idcr/ui` tokens.css, design-system.md §3d) switch
// with `.dark` on their own, so no `dark:` colour classes are needed. The error
// wash keeps --destructive as a background; its text uses --destructive-text.
const VARIANT_CLASSES: Readonly<Record<NoticeVariant, string>> = {
  info: "border-info-border bg-info-bg text-info-fg",
  warning: "border-warning-border bg-warning-bg text-warning-fg",
  error:
    "border-destructive/50 bg-destructive/10 text-destructive-text dark:border-destructive/60 dark:bg-destructive/15",
  success: "border-success-border bg-success-bg text-success-fg",
};

const VARIANT_ICON = {
  info: Info,
  warning: AlertTriangle,
  error: AlertCircle,
  success: CheckCircle2,
} as const;

const Notice = React.forwardRef<HTMLDivElement, NoticeProps>(
  (
    { variant = "info", title, actions, className, children, role, ...props },
    ref,
  ) => {
    const Icon = VARIANT_ICON[variant];
    const resolvedRole =
      role ?? (variant === "error" || variant === "warning" ? "alert" : "status");

    return (
      <div
        ref={ref}
        role={resolvedRole}
        className={cn(
          "flex flex-col gap-2 rounded-md border px-4 py-3 text-sm sm:flex-row sm:items-start sm:justify-between",
          VARIANT_CLASSES[variant],
          className,
        )}
        {...props}
      >
        <div className="flex items-start gap-2.5">
          <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            {title && <p className="font-semibold leading-snug">{title}</p>}
            <div className="leading-snug">{children}</div>
          </div>
        </div>
        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    );
  },
);
Notice.displayName = "Notice";

export { Notice };
