import "@testing-library/jest-dom/vitest";

// Radix UI Select / DropdownMenu / Popover rely on Pointer Capture,
// scrollIntoView, and ResizeObserver, which jsdom does not implement by default.
if (typeof Element !== "undefined") {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {};
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {};
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
}

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = function ResizeObserver() {
    return {
      observe() {},
      unobserve() {},
      disconnect() {},
    };
  } as unknown as typeof ResizeObserver;
}
