"use client";

import { Button, cn } from "@idcr/ui";
import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export interface ThemeToggleProps {
  /**
   * - "icon": compact circular icon button for the desktop navbar
   * - "menu": full-width labeled button for the expandable mobile menu drawer
   */
  readonly variant?: "icon" | "menu";
  /**
   * Matches the navbar's solid vs. unscrolled hero-overlay appearance in icon mode.
   */
  readonly isSolid?: boolean;
  readonly className?: string;
}

export function ThemeToggle({
  variant = "icon",
  isSolid = true,
  className,
}: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [isMounted, setIsMounted] = useState(false);
  const t = useTranslations("theme");

  useEffect(() => {
    // Intentional for SSR hydration — resolvedTheme is unknown on the server (and on
    // the client's first render before next-themes reads localStorage/media query).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);
  }, []);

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
        variant="ghost"
        size="icon"
        aria-hidden
        disabled
        className={cn("rounded-full", className)}
      />
    );
  }

  const isDark = resolvedTheme === "dark";
  const label = isDark ? t("toggleLight") : t("toggleDark");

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
        {isDark ? (
          <Sun className="size-4 shrink-0" aria-hidden="true" />
        ) : (
          <Moon className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span>{label}</span>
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
      className={cn(
        "rounded-full transition-colors",
        // Intentional media-overlay exception: unscrolled hero navbar sits over dark photography.
        isSolid
          ? "text-foreground/80 hover:bg-accent hover:text-foreground"
          : "text-white/90 hover:bg-white/15 hover:text-white",
        className,
      )}
    >
      {isDark ? (
        <Sun className="size-4" aria-hidden="true" />
      ) : (
        <Moon className="size-4" aria-hidden="true" />
      )}
    </Button>
  );
}
