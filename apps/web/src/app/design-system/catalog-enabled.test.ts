import { describe, expect, it } from "vitest";
import { isDesignSystemCatalogEnabled } from "./catalog-enabled";

describe("isDesignSystemCatalogEnabled", () => {
  it.each([
    ["production by VERCEL_ENV", { VERCEL_ENV: "production" }, false],
    [
      "production by VERCEL_TARGET_ENV",
      { VERCEL_ENV: "preview", VERCEL_TARGET_ENV: "production" },
      false,
    ],
    ["preview", { VERCEL_ENV: "preview" }, true],
    [
      "staging (reports preview with a staging target)",
      { VERCEL_ENV: "preview", VERCEL_TARGET_ENV: "staging" },
      true,
    ],
    ["development", { VERCEL_ENV: "development" }, true],
    ["unset (local)", {}, true],
  ] as const)("%s -> %s", (_label, env, expected) => {
    expect(isDesignSystemCatalogEnabled(env)).toBe(expected);
  });
});
