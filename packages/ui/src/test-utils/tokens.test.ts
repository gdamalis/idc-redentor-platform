// @vitest-environment node
import { describe, expect, it } from "vitest";
import { colourTokensIn, expectTokensInBothThemes } from "./tokens";

describe("test-utils/tokens", () => {
  it("extracts colour tokens through variants and alpha, skipping sizes", () => {
    expect(
      colourTokensIn(
        "text-sm text-2xs border-t border-l-4 bg-muted/50 text-foreground/90 " +
          "group-[.destructive]:hover:bg-destructive focus:ring-offset-background fill-current",
      ).sort(),
    ).toEqual(["background", "destructive", "foreground", "muted"]);
  });

  it("accepts declared tokens and rejects unknown tokens, raw palette and hex", () => {
    expect(() =>
      expectTokensInBothThemes("bg-background text-foreground"),
    ).not.toThrow();
    expect(() => expectTokensInBothThemes("bg-not-a-token")).toThrow();
    expect(() => expectTokensInBothThemes("text-gray-500")).toThrow();
    expect(() =>
      expectTokensInBothThemes("bg-[#fff] text-foreground"),
    ).toThrow();
  });
});
