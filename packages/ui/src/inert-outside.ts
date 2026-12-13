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
 * (its internal `@radix-ui/utils/aria-hidden` marks each element `data-aria-hidden`), but leaves it
 * focusable.
 * Axe reports that as `aria-hidden-focus` (serious) because it only knows dialogs as modal.
 * Marking the same elements `inert` while the popup is open removes them from the tab order, which
 * matches what the focus trap already does, and restores them when the popup unmounts.
 *
 * Returns a ref callback: Radix mounts its content only while open, so attach it to the Content.
 */
export function useInertOutside<T extends HTMLElement>(
  forwardedRef: React.ForwardedRef<T>,
): React.RefCallback<T> {
  // Keep the latest forwarded ref out of the callback's deps: an inline ref from the consumer would
  // otherwise change the callback every render, and React would detach and re-attach it each time.
  const forwarded = React.useRef(forwardedRef);
  React.useLayoutEffect(() => {
    forwarded.current = forwardedRef;
  });

  return React.useCallback((node: T | null) => {
    assignRef(forwarded.current, node);
    if (!node) return;

    // Radix marks the background in an effect after mount; wait for it.
    const marked: HTMLElement[] = [];
    const frame = requestAnimationFrame(() => {
      for (const element of document.querySelectorAll<HTMLElement>(
        "[data-aria-hidden]",
      )) {
        if (!element.inert) {
          element.inert = true;
          marked.push(element);
        }
      }
    });

    // Return a cleanup instead of relying on a later `ref(null)` call: Radix composes refs and, once
    // any of them returns a cleanup, React never calls this callback with `null` on unmount, so a
    // null-branch cleanup would never run and the page would stay inert after the popup closed.
    return () => {
      cancelAnimationFrame(frame);
      for (const element of marked) element.inert = false;
      assignRef(forwarded.current, null);
    };
  }, []);
}
