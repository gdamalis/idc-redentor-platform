import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";

import { cn } from "../../cn";

export interface SidebarProps extends React.ComponentPropsWithoutRef<"aside"> {
  readonly collapsed?: boolean;
}

const Sidebar = React.forwardRef<HTMLElement, SidebarProps>(
  ({ className, collapsed = false, ...props }, ref) => (
    <aside
      ref={ref}
      data-collapsed={collapsed ? "true" : undefined}
      className={cn(
        "group/sidebar flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground data-[collapsed=true]:w-[76px]",
        className,
      )}
      {...props}
    />
  ),
);
Sidebar.displayName = "Sidebar";

export type SidebarHeaderProps = React.ComponentPropsWithoutRef<"div">;

const SidebarHeader = React.forwardRef<HTMLDivElement, SidebarHeaderProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "flex min-h-14 flex-col justify-center border-b border-sidebar-border px-4 py-3 group-data-[collapsed=true]/sidebar:items-center group-data-[collapsed=true]/sidebar:px-2",
        className,
      )}
      {...props}
    />
  ),
);
SidebarHeader.displayName = "SidebarHeader";

export type SidebarNavProps = React.ComponentPropsWithoutRef<"nav">;

const SidebarNav = React.forwardRef<HTMLElement, SidebarNavProps>(
  ({ className, ...props }, ref) => (
    <nav
      ref={ref}
      className={cn("flex-1 space-y-4 overflow-y-auto p-3", className)}
      {...props}
    />
  ),
);
SidebarNav.displayName = "SidebarNav";

export type SidebarGroupProps = React.ComponentPropsWithoutRef<"div">;

const SidebarGroup = React.forwardRef<HTMLDivElement, SidebarGroupProps>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("space-y-1", className)} {...props} />
  ),
);
SidebarGroup.displayName = "SidebarGroup";

export type SidebarGroupLabelProps = React.ComponentPropsWithoutRef<"div">;

const SidebarGroupLabel = React.forwardRef<
  HTMLDivElement,
  SidebarGroupLabelProps
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground group-data-[collapsed=true]/sidebar:hidden",
      className,
    )}
    {...props}
  />
));
SidebarGroupLabel.displayName = "SidebarGroupLabel";

const sidebarItemVariants = cva(
  "flex w-full min-h-9 min-w-11 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 aria-[disabled=true]:pointer-events-none aria-[disabled=true]:opacity-45 data-[active=true]:bg-primary/10 data-[active=true]:text-primary dark:data-[active=true]:bg-primary/18 aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary dark:aria-[current=page]:bg-primary/18 group-data-[collapsed=true]/sidebar:justify-center group-data-[collapsed=true]/sidebar:px-0 [&_svg]:size-4 [&_svg]:shrink-0",
);

export interface SidebarItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  readonly asChild?: boolean;
  readonly active?: boolean;
  readonly disabled?: boolean;
}

const SidebarItem = React.forwardRef<HTMLButtonElement, SidebarItemProps>(
  (
    { className, asChild = false, active, disabled, type, ...props },
    ref,
  ) => {
    const activeProps = active
      ? ({ "data-active": "true", "aria-current": "page" } as const)
      : {};
    const disabledProps = disabled ? ({ "aria-disabled": "true" } as const) : {};

    if (asChild) {
      return (
        <Slot
          ref={ref}
          className={cn(sidebarItemVariants(), className)}
          {...activeProps}
          {...disabledProps}
          {...props}
        />
      );
    }

    return (
      <button
        ref={ref}
        type={type ?? "button"}
        disabled={disabled}
        className={cn(sidebarItemVariants(), className)}
        {...activeProps}
        {...disabledProps}
        {...props}
      />
    );
  },
);
SidebarItem.displayName = "SidebarItem";

export type SidebarItemLabelProps = React.ComponentPropsWithoutRef<"span">;

const SidebarItemLabel = React.forwardRef<
  HTMLSpanElement,
  SidebarItemLabelProps
>(({ className, ...props }, ref) => (
  <span
    ref={ref}
    className={cn(
      "truncate group-data-[collapsed=true]/sidebar:hidden",
      className,
    )}
    {...props}
  />
));
SidebarItemLabel.displayName = "SidebarItemLabel";

export type SidebarFooterProps = React.ComponentPropsWithoutRef<"div">;

const SidebarFooter = React.forwardRef<HTMLDivElement, SidebarFooterProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "flex items-center gap-2.5 border-t border-sidebar-border p-3 group-data-[collapsed=true]/sidebar:justify-center group-data-[collapsed=true]/sidebar:px-2",
        className,
      )}
      {...props}
    />
  ),
);
SidebarFooter.displayName = "SidebarFooter";

export {
  Sidebar,
  SidebarHeader,
  SidebarNav,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarItem,
  SidebarItemLabel,
  SidebarFooter,
  sidebarItemVariants,
};
