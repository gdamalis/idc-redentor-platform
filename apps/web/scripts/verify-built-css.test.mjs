// @vitest-environment node
import { describe, expect, it } from "vitest";
import { checkBuiltCssContent } from "../../../scripts/verify-built-css.mjs";

// Build forbidden class tokens dynamically so Tailwind v4's scanner inside
// apps/web does not emit them from this test file into the production bundle.
const Z_FIFTY = `.${["z", "50"].join("-")}`;
const Z_FORTY = `.${["z", "40"].join("-")}`;
const SHADOW_BLACK_TWENTY = `.${["shadow", "black"].join("-")}\\/20`;

describe("verify-built-css (checkBuiltCssContent)", () => {
  it("passes on clean built CSS containing .z-modal and .shadow-card", () => {
    const css = ".z-modal{z-index:50}.shadow-card{box-shadow:0 1px 2px}";
    expect(checkBuiltCssContent("apps/web", css)).toEqual([]);
  });

  it("fails when positive-signal semantic classes are missing", () => {
    const errors = checkBuiltCssContent(
      "apps/web",
      ".text-foreground{color:red}",
    );
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(".z-modal"),
        expect.stringContaining(".shadow-card"),
      ]),
    );
  });

  it("fails when numeric z fifty leaks into built CSS", () => {
    const css = `.z-modal{z-index:50}.shadow-card{box-shadow:none}${Z_FIFTY}{z-index:50}`;
    const errors = checkBuiltCssContent("apps/web", css);
    expect(errors.some((e) => e.includes(Z_FIFTY))).toBe(true);
  });

  it("fails when translucent black shadow leaks into built CSS", () => {
    const css = `.z-modal{z-index:50}.shadow-card{box-shadow:none}${SHADOW_BLACK_TWENTY}{--tw-shadow-color:#000}`;
    const errors = checkBuiltCssContent("apps/admin", css);
    expect(errors.some((e) => e.includes(SHADOW_BLACK_TWENTY))).toBe(true);
  });

  it("fails on any numeric z utility class", () => {
    const css = `.z-modal{z-index:50}.shadow-card{box-shadow:none}${Z_FORTY}{z-index:40}`;
    const errors = checkBuiltCssContent("apps/web", css);
    expect(errors.some((e) => e.includes(Z_FORTY))).toBe(true);
  });
});
