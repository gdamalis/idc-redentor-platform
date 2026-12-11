import { describe, it, expect } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("joins truthy classes and drops falsey ones", () => {
    const maybe = (cond: boolean) => cond && "b";
    expect(cn("a", maybe(false), undefined, "c")).toBe("a c");
  });

  it("merges conflicting tailwind utilities (last wins)", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });
});

describe("cn with the design-system tokens (ICR-249)", () => {
  // tailwind-merge reads `shadow-card` as a shadow colour and does not know `z-modal` is a
  // z-index unless cn is extended with the token names (lesson kept as a test).
  it("lets a later elevation replace an earlier one", () => {
    expect(cn("shadow-card", "shadow-overlay")).toBe("shadow-overlay");
  });

  it("keeps an elevation next to a shadow colour", () => {
    expect(cn("shadow-card", "shadow-black/20")).toBe(
      "shadow-card shadow-black/20",
    );
  });

  it("lets a later named layer replace an earlier one", () => {
    expect(cn("z-modal", "z-dropdown")).toBe("z-dropdown");
  });

  it("lets a named layer replace a raw z-index", () => {
    expect(cn("z-50", "z-modal")).toBe("z-modal");
  });
});
