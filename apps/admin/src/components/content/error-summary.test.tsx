import { afterEach, describe, expect, it, vi } from "vitest";
import { focusFieldByPath } from "./error-summary";

// ICR-249: the scroll to a field with an error respects "reduce motion".
function stubReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduce && query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function scrollBehaviorUsed(): ScrollBehavior | undefined {
  document.body.innerHTML = `<div data-field-path="title"><input /></div>`;
  const container = document.querySelector<HTMLElement>("[data-field-path]")!;
  const scrollIntoView = vi.fn();
  container.scrollIntoView = scrollIntoView;
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });
  focusFieldByPath("title", "general", vi.fn());
  return (scrollIntoView.mock.calls[0]?.[0] as ScrollIntoViewOptions)?.behavior;
}

describe("focusFieldByPath scrolling", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("scrolls instantly when the visitor asks to reduce motion", () => {
    stubReducedMotion(true);
    expect(scrollBehaviorUsed()).toBe("auto");
  });

  it("scrolls smoothly otherwise", () => {
    stubReducedMotion(false);
    expect(scrollBehaviorUsed()).toBe("smooth");
  });
});
