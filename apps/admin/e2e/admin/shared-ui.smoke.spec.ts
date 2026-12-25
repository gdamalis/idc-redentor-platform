/**
 * ICR-250: the admin pages adopt the shared PageHeader and Toaster. Anonymous
 * check on the sign-in pages (no sign-in, no state change): exactly one h1,
 * rendered by PageHeader, the notifications region the Toaster mounts exists,
 * and nothing logs an error or warns about hydration.
 */
import { expect, test } from "@playwright/test";

const CASES = [
  { path: "/es-AR/login", region: "Notificaciones" },
  { path: "/en-US/login", region: "Notifications" },
] as const;

for (const { path, region } of CASES) {
  test.describe(`shared UI on ${path}`, () => {
    test("has one h1 inside the page header and a notifications region", async ({
      page,
    }) => {
      const problems: string[] = [];
      page.on("console", (message) => {
        const text = message.text();
        if (message.type() === "error" || /hydrat/i.test(text)) {
          problems.push(`${message.type()}: ${text}`);
        }
      });
      page.on("pageerror", (error) =>
        problems.push(`pageerror: ${error.message}`),
      );

      await page.goto(path);
      await page.waitForLoadState("networkidle");

      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator('[data-slot="page-header"] h1')).toHaveCount(1);
      await expect(page.getByRole("region", { name: region })).toBeAttached();
      expect(problems).toEqual([]);
    });
  });
}
