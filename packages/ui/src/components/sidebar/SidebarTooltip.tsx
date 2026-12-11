"use client";

import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";

import { TOOLTIP_CONTENT_CLASSES } from "../tooltip";

export type SidebarTooltipProviderProps = React.ComponentPropsWithoutRef<
  typeof TooltipPrimitive.Provider
>;

function SidebarTooltipProvider({
  delayDuration = 200,
  ...props
}: SidebarTooltipProviderProps) {
  return <TooltipPrimitive.Provider delayDuration={delayDuration} {...props} />;
}
SidebarTooltipProvider.displayName = "SidebarTooltipProvider";

export interface SidebarTooltipItemProps {
  readonly collapsed?: boolean;
  readonly tooltip?: React.ReactNode;
  readonly side?: "right" | "left" | "top" | "bottom";
  readonly children: React.ReactElement;
}

function SidebarTooltipItem({
  collapsed = false,
  tooltip,
  side = "right",
  children,
}: SidebarTooltipItemProps) {
  if (!collapsed || !tooltip) {
    return children;
  }

  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={8}
          className={TOOLTIP_CONTENT_CLASSES}
        >
          {tooltip}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
SidebarTooltipItem.displayName = "SidebarTooltipItem";

export { SidebarTooltipProvider, SidebarTooltipItem };
