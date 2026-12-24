// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkBuiltCssContent,
  verifyBuiltApps,
} from "../../../scripts/verify-built-css.mjs";

// Build forbidden class tokens dynamically so Tailwind v4's scanner inside
// apps/web does not emit them from this test file into the production bundle.
const tw = (...parts) => parts.join("-");
const Z_FIFTY = `.${tw("z", "50")}`;
const Z_FORTY = `.${tw("z", "40")}`;
const SHADOW_BLACK_TWENTY = `.${tw("shadow", "black")}\\/20`;
const BG_RED_500 = tw("bg", "red", "500");
const HOVER_BG_AMBER_500 = `hover:${tw("bg", "amber", "500")}`;
const TEXT_PINK_500 = tw("text", "pink", "500");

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

  it("fails when a dynamically supplied test-only class appears in built CSS while ignoring :where() markers", () => {
    const css = [
      ".z-modal{z-index:50}",
      ".shadow-card{box-shadow:none}",
      ".peer-disabled\\:opacity-70:is(:where(.peer):disabled ~ *){opacity:.7}",
      `@media (min-width:48rem){.${BG_RED_500}{background-color:red}}`,
    ].join("");
    const errors = checkBuiltCssContent("apps/web", css, {
      forbiddenClasses: [BG_RED_500, "peer"],
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(BG_RED_500);
    expect(errors[0]).not.toContain("peer");
  });
});

describe("verify-built-css (verifyBuiltApps dynamic packages/ui test-only detection)", () => {
  function createFixtureRepo({ webCss, adminCss }) {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "idcr-verify-css-"));
    mkdirSync(path.join(tmp, "packages/ui/src/__tests__"), { recursive: true });
    mkdirSync(path.join(tmp, "packages/ui/src/test-utils"), {
      recursive: true,
    });
    mkdirSync(path.join(tmp, "apps/web/src"), { recursive: true });
    mkdirSync(path.join(tmp, "apps/web/.next/static/chunks"), {
      recursive: true,
    });
    mkdirSync(path.join(tmp, "apps/admin/src"), { recursive: true });
    mkdirSync(path.join(tmp, "apps/admin/.next/static/chunks"), {
      recursive: true,
    });

    writeFileSync(
      path.join(tmp, "packages/ui/src/Button.tsx"),
      'export const Button = () => <button className="bg-card z-modal shadow-card" />;\n',
    );
    writeFileSync(
      path.join(tmp, "packages/ui/src/leak.test.js"),
      `export const cls = "${BG_RED_500} bg-card";\n`,
    );
    writeFileSync(
      path.join(tmp, "packages/ui/src/__tests__/helper.mjs"),
      `export const cls = "${HOVER_BG_AMBER_500}";\n`,
    );
    writeFileSync(
      path.join(tmp, "packages/ui/src/test-utils/fixture.ts"),
      `export const cls = "${TEXT_PINK_500}";\n`,
    );
    writeFileSync(
      path.join(tmp, "apps/web/src/page.tsx"),
      'export const Page = () => <main className="bg-background" />;\n',
    );
    writeFileSync(
      path.join(tmp, "apps/admin/src/page.tsx"),
      'export const Page = () => <main className="bg-card" />;\n',
    );
    writeFileSync(
      path.join(tmp, "apps/web/.next/static/chunks/app.css"),
      webCss,
    );
    writeFileSync(
      path.join(tmp, "apps/admin/.next/static/chunks/app.css"),
      adminCss,
    );
    return tmp;
  }

  it("passes when built CSS contains only real source classes (including ones shared with tests)", () => {
    const cleanCss =
      ".z-modal{z-index:50}.shadow-card{box-shadow:none}.bg-card{background:#fff}.bg-background{background:#f9fafb}";
    const tmp = createFixtureRepo({ webCss: cleanCss, adminCss: cleanCss });
    try {
      const { errors } = verifyBuiltApps(tmp);
      expect(errors).toEqual([]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("fails when a test-only class from a packages/ui .test.js fixture leaks into apps/web built CSS", () => {
    const cleanCss = ".z-modal{z-index:50}.shadow-card{box-shadow:none}";
    const leakedWebCss = `${cleanCss}.${BG_RED_500}{background-color:#ef4444}`;
    const tmp = createFixtureRepo({ webCss: leakedWebCss, adminCss: cleanCss });
    try {
      const { errors } = verifyBuiltApps(tmp);
      expect(
        errors.some((e) => e.includes("apps/web") && e.includes(BG_RED_500)),
      ).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("fails when test-only classes from packages/ui __tests__/ or test-utils/ leak into built CSS", () => {
    const cleanCss = ".z-modal{z-index:50}.shadow-card{box-shadow:none}";
    const leakedWebCss = `${cleanCss}.${TEXT_PINK_500}{color:pink}`;
    const leakedAdminCss = `${cleanCss}.hover\\:${tw("bg", "amber", "500")}:hover{background-color:amber}`;
    const tmp = createFixtureRepo({
      webCss: leakedWebCss,
      adminCss: leakedAdminCss,
    });
    try {
      const { errors } = verifyBuiltApps(tmp);
      expect(
        errors.some((e) => e.includes("apps/web") && e.includes(TEXT_PINK_500)),
      ).toBe(true);
      expect(
        errors.some(
          (e) => e.includes("apps/admin") && e.includes(HOVER_BG_AMBER_500),
        ),
      ).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
