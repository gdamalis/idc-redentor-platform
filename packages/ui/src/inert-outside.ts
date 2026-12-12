import * as React from "react";

function assignRef<T>(ref: React.ForwardedRef<T>, value: T | null): void {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref) {
    ref.current = value;
  }
}

/**
 * Radix hides everything outside a modal popup (Select, DropdownMenu) with `aria-hidden`
 * (the `aria-hidden` package marks each element `data-aria-hidden`), but leaves it focusable.
 * Axe reports that as `aria-hidden-focus` (serious) because it only knows dialogs as modal.
 * Marking the same elements `inert` while the popup is open removes them from the tab order, which
 * matches what the focus trap already does, and restores them when the popup unmounts.
 *
 * Returns a ref callback: Radix mounts its content only while open, so attach it to the Content.
 */
export function useInertOutside<T extends HTMLElement>(
  forwardedRef: React.ForwardedRef<T>,
): React.RefCallback<T> {
  const marked = React.useRef<HTMLElement[]>([]);
  const frame = React.useRef(0);

  return React.useCallback(
    (node: T | null) => {
      assignRef(forwardedRef, node);

      if (node) {
        // Radix marks the background in an effect after mount; wait for it.
        frame.current = requestAnimationFrame(() => {
          for (const element of document.querySelectorAll<HTMLElement>(
            "[data-aria-hidden]",
          )) {
            if (!element.inert) {
              element.inert = true;
              marked.current.push(element);
            }
          }
        });
        return;
      }

      cancelAnimationFrame(frame.current);
      for (const element of marked.current) {
        element.inert = false;
      }
      marked.current = [];
    },
    [forwardedRef],
  );
}
