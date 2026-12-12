import { expect, test } from "@playwright/test";

const prodBaseURL = process.env.DESIGN_SYSTEM_PROD_BASE_URL;

test.describe("production guard", () => {
  test.skip(
    !prodBaseURL,
    "DESIGN_SYSTEM_PROD_BASE_URL is set by the check wrapper",
  );

  test("the same build answers 200 without the flag and 404 with VERCEL_ENV=production", async ({
    request,
  }) => {
    expect(prodBaseURL, "set by scripts/design-system-check.mjs").toBeTruthy();
    const open = await request.get("/design-system");
    expect(open.status()).toBe(200);

    const production = await request.get(`${prodBaseURL}/design-system`);
    expect(production.status()).toBe(404);
  });
});
