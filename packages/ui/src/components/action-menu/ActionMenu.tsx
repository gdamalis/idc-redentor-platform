"use client";

import * as React from "react";
import { MoreHorizontal } from "lucide-react";

import { Button } from "../button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../dropdown-menu";

export interface ActionMenuItem {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly variant?: "default" | "destructive";
  readonly disabled?: boolean;
  readonly onSelect: () => void;
}

export interface ActionMenuProps {
  readonly triggerLabel: string;
  readonly items: readonly ActionMenuItem[];
  readonly align?: "start" | "center" | "end";
}

export function ActionMenu({
  triggerLabel,
  items,
  align = "end",
}: ActionMenuProps) {
  const didSelectItemRef = React.useRef(false);

  if (items.length === 0) return null;

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={triggerLabel}
        >
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align={align}
        sideOffset={4}
        onCloseAutoFocus={(event) => {
          if (didSelectItemRef.current) {
            // Prevent focus return to the trigger button from racing with a
            // Dialog opened by the selected action (Radix focusOutside bug).
            event.preventDefault();
            didSelectItemRef.current = false;
          }
        }}
        className="min-w-52"
      >
        {items.map((item) => (
          <DropdownMenuItem
            key={item.id}
            disabled={item.disabled}
            variant={item.variant}
            onSelect={() => {
              if (!item.disabled) {
                didSelectItemRef.current = true;
                window.setTimeout(() => {
                  item.onSelect();
                }, 0);
              }
            }}
            className="flex-col items-start gap-0.5 py-2"
          >
            <span>{item.label}</span>
            {item.hint && (
              <span className="text-xs text-muted-foreground">{item.hint}</span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
