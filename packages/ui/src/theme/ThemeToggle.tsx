"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Button } from "../components/button";
import { cn } from "../cn";

export interface ThemeToggleLabels {
  /** Accessible name (and menu text) while the light theme is showing. */
  readonly toDark: string;
  /** Accessible name (and menu text) while the dark theme is showing. */
  readonly toLight: string;
}

export interface ThemeToggleProps {
  /**
   * - ghost: round icon button (public site navbar)
   * - outline: square icon button (admin topbar)
   * - menu: full-width labeled row (public site mobile menu)
   */
  readonly variant: "ghost" | "outline" | "menu";
  readonly labels: ThemeToggleLabels;
  readonly className?: string;
}

const subscribeNoop = () => () => {};

export function ThemeToggle({ variant, labels, className }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  // false on the server and during the hydration pass, true afterwards: the
  // placeholder keeps server and first client markup identical (resolvedTheme
  // is unknown until next-themes reads storage / the media query).
  const isMounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  if (!isMounted) {
    if (variant === "menu") {
      return (
        <Button
          type="button"
          variant="outline"
          aria-hidden
          disabled
          className={cn("w-full justify-start gap-2.5", className)}
        />
      );
    }
    return (
      <Button
        type="button"
        variant={variant}
        size="icon"
        aria-hidden
        disabled
        className={
          variant === "ghost" ? cn("rounded-full", className) : className
        }
      />
    );
  }

  const isDark = resolvedTheme === "dark";
  const label = isDark ? labels.toLight : labels.toDark;
  const Icon = isDark ? Sun : Moon;

  function handleToggle() {
    setTheme(isDark ? "light" : "dark");
  }

  if (variant === "menu") {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={handleToggle}
        aria-label={label}
        className={cn(
          "w-full justify-start gap-2.5 rounded-lg border-border bg-card text-card-foreground hover:bg-accent hover:text-accent-foreground",
          className,
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </Button>
    );
  }

  if (variant === "outline") {
    return (
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={handleToggle}
        aria-label={label}
        className={className}
      >
        <Icon className="size-4" aria-hidden="true" />
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={handleToggle}
      aria-label={label}
      title={label}
      className={cn("rounded-full transition-colors", className)}
    >
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  );
}
