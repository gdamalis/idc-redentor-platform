import type { HTMLAttributes } from "react";

import { cn } from "../../cn";

export interface DividerProps extends HTMLAttributes<HTMLHRElement> {
  readonly variant?: "horizontal" | "vertical";
  readonly className?: string;
}

export function Divider({
  variant = "horizontal",
  className,
  ...props
}: DividerProps) {
  return (
    <hr
      aria-orientation={variant}
      className={cn(
        "border-0 border-border",
        variant === "horizontal"
          ? "border-t my-4 w-full"
          : "border-l mx-2 h-full min-h-4 w-px self-stretch",
        className,
      )}
      {...props}
    />
  );
}
