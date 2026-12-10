"use client";

import * as React from "react";
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../../cn";

export interface SegmentedToggleProps extends Omit<
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Root>,
  "type" | "value" | "defaultValue" | "onValueChange"
> {
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onValueChange?: (value: string) => void;
  readonly allowDeselect?: boolean;
}

const SegmentedToggle = React.forwardRef<
  React.ComponentRef<typeof ToggleGroupPrimitive.Root>,
  SegmentedToggleProps
>(
  (
    {
      className,
      value,
      defaultValue,
      onValueChange,
      allowDeselect = false,
      role,
      ...props
    },
    ref,
  ) => {
    const isControlled = value !== undefined;
    const [internalValue, setInternalValue] = React.useState(
      defaultValue ?? "",
    );

    const handleValueChange = (nextValue: string) => {
      if (!allowDeselect && nextValue === "") {
        return;
      }
      if (!isControlled) {
        setInternalValue(nextValue);
      }
      onValueChange?.(nextValue);
    };

    return (
      <ToggleGroupPrimitive.Root
        ref={ref}
        type="single"
        role={role ?? "radiogroup"}
        value={isControlled ? value : internalValue}
        onValueChange={handleValueChange}
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-border bg-card p-0.5",
          className,
        )}
        {...props}
      />
    );
  },
);
SegmentedToggle.displayName = "SegmentedToggle";

const segmentedToggleItemVariants = cva(
  "inline-flex min-w-11 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-45 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground",
  {
    variants: {
      size: {
        default: "h-9 px-3.5 text-sm",
        sm: "h-8 px-3 text-xs",
      },
    },
    defaultVariants: {
      size: "default",
    },
  },
);

export interface SegmentedToggleItemProps
  extends
    React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Item>,
    VariantProps<typeof segmentedToggleItemVariants> {}

const SegmentedToggleItem = React.forwardRef<
  React.ComponentRef<typeof ToggleGroupPrimitive.Item>,
  SegmentedToggleItemProps
>(({ className, size, ...props }, ref) => (
  <ToggleGroupPrimitive.Item
    ref={ref}
    className={cn(segmentedToggleItemVariants({ size }), className)}
    {...props}
  />
));
SegmentedToggleItem.displayName = "SegmentedToggleItem";

export { SegmentedToggle, SegmentedToggleItem };
