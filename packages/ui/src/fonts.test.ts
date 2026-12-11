import { describe, expect, it, vi } from "vitest";

const { outfitSpy, playfairSpy } = vi.hoisted(() => ({
  outfitSpy: vi.fn((options: { variable: string }) => ({
    variable: `cls-${options.variable}`,
  })),
  playfairSpy: vi.fn((options: { variable: string }) => ({
    variable: `cls-${options.variable}`,
  })),
}));

vi.mock("next/font/google", () => ({
  Outfit: outfitSpy,
  Playfair_Display: playfairSpy,
}));

import { fontVariables, outfit, playfairDisplay } from "./fonts";

describe("@idcr/ui/fonts", () => {
  it("defines Outfit once with the --font-outfit variable", () => {
    expect(outfitSpy).toHaveBeenCalledTimes(1);
    expect(outfitSpy).toHaveBeenCalledWith({
      subsets: ["latin"],
      variable: "--font-outfit",
    });
    expect(outfit.variable).toBe("cls---font-outfit");
  });

  it("defines Playfair Display once with the --font-playfair variable", () => {
    expect(playfairSpy).toHaveBeenCalledTimes(1);
    expect(playfairSpy).toHaveBeenCalledWith({
      subsets: ["latin"],
      variable: "--font-playfair",
    });
    expect(playfairDisplay.variable).toBe("cls---font-playfair");
  });

  it("joins both variable class names for the body className", () => {
    expect(fontVariables).toBe(
      `${outfit.variable} ${playfairDisplay.variable}`,
    );
  });
});
