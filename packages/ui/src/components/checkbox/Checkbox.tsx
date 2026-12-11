"use client";

import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";

import { cn } from "../../cn";

export interface CheckboxProps extends React.ComponentPropsWithoutRef<
  typeof CheckboxPrimitive.Root
> {
  readonly label?: React.ReactNode;
}

const Checkbox = React.forwardRef<
  React.ComponentRef<typeof CheckboxPrimitive.Root>,
  CheckboxProps
>(({ className, label, id, ...props }, ref) => {
  const generatedId = React.useId();
  const resolvedId = id ?? (label ? generatedId : undefined);

  const checkbox = (
    <CheckboxPrimitive.Root
      ref={ref}
      id={resolvedId}
      className={cn(
        "group inline-flex size-8 max-md:size-11 pointer-coarse:size-11 shrink-0 cursor-pointer items-center justify-center rounded-md focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="flex size-4 items-center justify-center rounded border border-input bg-background shadow-card transition-colors group-focus-visible:border-ring group-focus-visible:ring-1 group-focus-visible:ring-ring group-data-[state=checked]:border-primary group-data-[state=checked]:bg-primary group-data-[state=checked]:text-primary-foreground group-data-[state=indeterminate]:border-primary group-data-[state=indeterminate]:bg-primary group-data-[state=indeterminate]:text-primary-foreground">
        <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
          <Minus
            className="hidden size-3.5 group-data-[state=indeterminate]:block"
            aria-hidden="true"
          />
          <Check
            className="hidden size-3.5 group-data-[state=checked]:block"
            aria-hidden="true"
          />
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  );

  if (!label) return checkbox;

  return (
    <label
      htmlFor={resolvedId}
      className="inline-flex cursor-pointer items-center gap-1.5 text-sm leading-snug select-none has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
    >
      {checkbox}
      <span>{label}</span>
    </label>
  );
});
Checkbox.displayName = CheckboxPrimitive.Root.displayName;

export { Checkbox };
