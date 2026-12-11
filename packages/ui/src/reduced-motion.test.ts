// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// ICR-249: visitors who ask their device to reduce motion get no sliding, scaling or fading from
// CSS. The rule lives in base.css (loaded by both apps) inside @layer base; !important in an
// earlier layer beats every utility, including arbitrary animation delays.
const css = readFileSync(path.join(__dirname, "base.css"), "utf8");

function reduceBlock(): string {
  const start = css.indexOf("@media (prefers-reduced-motion: reduce)");
  expect(start, "reduce-motion media query").toBeGreaterThan(-1);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error("unbalanced reduce-motion block");
}

describe("base.css reduced-motion rule (ICR-249)", () => {
  it("sits inside @layer base", () => {
    const layerStart = css.indexOf("@layer base");
    const mediaStart = css.indexOf("@media (prefers-reduced-motion: reduce)");
    expect(mediaStart).toBeGreaterThan(layerStart);
    // @layer base's closing brace comes after the media block.
    const open = css.indexOf("{", layerStart);
    let depth = 0;
    let end = -1;
    for (let i = open; i < css.length; i++) {
      if (css[i] === "{") depth++;
      if (css[i] === "}" && --depth === 0) {
        end = i;
        break;
      }
    }
    expect(mediaStart).toBeLessThan(end);
  });

  it("exempts the spinner and covers pseudo-elements", () => {
    const block = reduceBlock();
    expect(block).toContain("*:not(.animate-spin)");
    expect(block).toContain("*::before");
    expect(block).toContain("*::after");
  });

  it("forces the six declarations with !important and durations of 0.01ms", () => {
    const block = reduceBlock();
    for (const decl of [
      "animation-duration: 0.01ms !important",
      "animation-iteration-count: 1 !important",
      "animation-delay: 0s !important",
      "transition-duration: 0.01ms !important",
      "transition-delay: 0s !important",
      "scroll-behavior: auto !important",
    ]) {
      expect(block).toContain(decl);
    }
  });
});
