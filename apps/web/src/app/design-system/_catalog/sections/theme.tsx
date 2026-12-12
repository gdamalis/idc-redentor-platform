"use client";

import { ThemeToggle } from "@idcr/ui/theme";
import { Group } from "../frame";

export const THEME_TOGGLE_LABELS = {
  toDark: "Switch to dark theme",
  toLight: "Switch to light theme",
} as const;

export function ThemeToggleSection() {
  return (
    <Group label="Variants: ghost, outline, menu">
      <ThemeToggle variant="ghost" labels={THEME_TOGGLE_LABELS} />
      <ThemeToggle variant="outline" labels={THEME_TOGGLE_LABELS} />
      <div className="w-56">
        <ThemeToggle variant="menu" labels={THEME_TOGGLE_LABELS} />
      </div>
    </Group>
  );
}
