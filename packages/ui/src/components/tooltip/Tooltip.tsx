"use client";

import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";

/** Shared by `Tooltip` and `SidebarTooltipItem` so both look identical. */
export const TOOLTIP_CONTENT_CLASSES =
  "z-dropdown rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs font-medium text-popover-foreground shadow-raised";

export interface TooltipProps {
  readonly content: React.ReactNode;
  readonly side?: "top" | "right" | "bottom" | "left";
  readonly delayDuration?: number;
  /** The trigger, rendered through `asChild`. */
  readonly children: React.ReactElement;
}

/**
 * A hover/focus label for icon-only controls. Keep the control's `aria-label`:
 * touch never opens a tooltip.
 */
export function Tooltip({
  content,
  side = "top",
  delayDuration = 200,
  children,
}: TooltipProps) {
  return (
    <TooltipPrimitive.Provider delayDuration={delayDuration}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            sideOffset={8}
            className={TOOLTIP_CONTENT_CLASSES}
          >
            {content}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
