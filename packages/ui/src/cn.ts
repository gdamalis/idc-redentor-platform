import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";
import { ELEVATIONS, Z_LAYERS } from "./layers";

// The design-system names (ICR-249) must be known to tailwind-merge, or `shadow-card` is read as a
// shadow colour and `z-modal` is not seen as a z-index, so conflicting classes would not merge.
const twMerge = extendTailwindMerge({
  extend: {
    theme: { shadow: [...ELEVATIONS] },
    classGroups: { z: [{ z: Object.keys(Z_LAYERS) }] },
  },
});

/**
 * Combines classNames and merges tailwind classes efficiently
 * @example cn("text-foreground", isActive && "bg-primary")
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
