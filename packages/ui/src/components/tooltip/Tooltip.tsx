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

interface FocusOpenSnapshot {
  readonly trigger: HTMLElement;
  readonly top: number;
  readonly left: number;
}

const useIsomorphicLayoutEffect =
  typeof globalThis.document !== "undefined"
    ? React.useLayoutEffect
    : React.useEffect;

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
  const [isOpen, setIsOpen] = React.useState(false);
  const pendingFocusTriggerRef = React.useRef<HTMLElement | null>(null);
  const focusOpenRef = React.useRef<FocusOpenSnapshot | null>(null);
  const suppressNextCloseRef = React.useRef(false);

  const handleTriggerFocus = (event: React.FocusEvent<HTMLButtonElement>) => {
    if (event.defaultPrevented) return;
    const trigger = event.currentTarget;
    pendingFocusTriggerRef.current = trigger;
    queueMicrotask(() => {
      if (pendingFocusTriggerRef.current === trigger) {
        pendingFocusTriggerRef.current = null;
      }
    });
  };

  const resetAndClose = (event: React.SyntheticEvent) => {
    if (event.defaultPrevented) return;
    pendingFocusTriggerRef.current = null;
    focusOpenRef.current = null;
    suppressNextCloseRef.current = false;
    setIsOpen(false);
  };

  const handleTriggerBlur = (event: React.FocusEvent<HTMLButtonElement>) => {
    resetAndClose(event);
  };

  const handleTriggerPointerDown = (
    event: React.PointerEvent<HTMLButtonElement>,
  ) => {
    resetAndClose(event);
  };

  const handleTriggerClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    resetAndClose(event);
  };

  const handleContentDismiss = () => {
    focusOpenRef.current = null;
    suppressNextCloseRef.current = false;
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      suppressNextCloseRef.current = false;
      const trigger = pendingFocusTriggerRef.current;
      pendingFocusTriggerRef.current = null;
      if (trigger) {
        const rect = trigger.getBoundingClientRect();
        focusOpenRef.current = { trigger, top: rect.top, left: rect.left };
      } else {
        focusOpenRef.current = null;
      }
      setIsOpen(true);
      return;
    }

    if (suppressNextCloseRef.current) {
      suppressNextCloseRef.current = false;
      return;
    }

    focusOpenRef.current = null;
    setIsOpen(false);
  };

  // Focusing an off-screen trigger scrolls it into view synchronously, dispatches `focus` (opening
  // the tooltip), and delivers the browser's `scroll` event on the next frame. Radix's own
  // capture-phase `window` `scroll` listener (registered in `TooltipContentImpl`'s `useEffect`)
  // would immediately close the tooltip. Registering in a layout effect guarantees our listener
  // runs before Radix's even across `Portal` mount; `MessageChannel` schedules the safety-net
  // reset after the current scroll-event task (unlike `queueMicrotask`, which real browsers flush
  // between individual DOM event listeners).
  useIsomorphicLayoutEffect(() => {
    if (!isOpen) return;

    let activeChannel: MessageChannel | null = null;
    const closeActiveChannel = () => {
      if (!activeChannel) return;
      activeChannel.port1.onmessage = null;
      activeChannel.port1.close();
      activeChannel.port2.close();
      activeChannel = null;
    };

    const handleScroll = (event: Event) => {
      const snapshot = focusOpenRef.current;
      if (!snapshot) return;
      if (
        !(event.target instanceof Node) ||
        !event.target.contains(snapshot.trigger)
      ) {
        return;
      }

      const rect = snapshot.trigger.getBoundingClientRect();
      const hasNotMoved =
        Math.abs(rect.top - snapshot.top) < 1 &&
        Math.abs(rect.left - snapshot.left) < 1;

      if (
        hasNotMoved &&
        globalThis.document.activeElement === snapshot.trigger
      ) {
        focusOpenRef.current = null;
        suppressNextCloseRef.current = true;
        closeActiveChannel();
        if (typeof MessageChannel !== "undefined") {
          const channel = new MessageChannel();
          activeChannel = channel;
          channel.port1.onmessage = () => {
            suppressNextCloseRef.current = false;
            closeActiveChannel();
          };
          channel.port2.postMessage(null);
        }
        return;
      }

      focusOpenRef.current = null;
      suppressNextCloseRef.current = false;
    };

    window.addEventListener("scroll", handleScroll, { capture: true });
    return () => {
      closeActiveChannel();
      suppressNextCloseRef.current = false;
      window.removeEventListener("scroll", handleScroll, { capture: true });
    };
  }, [isOpen]);

  return (
    <TooltipPrimitive.Provider delayDuration={delayDuration}>
      <TooltipPrimitive.Root open={isOpen} onOpenChange={handleOpenChange}>
        <TooltipPrimitive.Trigger
          asChild
          onFocus={handleTriggerFocus}
          onBlur={handleTriggerBlur}
          onPointerDown={handleTriggerPointerDown}
          onClick={handleTriggerClick}
        >
          {children}
        </TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            sideOffset={8}
            className={TOOLTIP_CONTENT_CLASSES}
            onEscapeKeyDown={handleContentDismiss}
            onPointerDownOutside={handleContentDismiss}
          >
            {content}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
