import { defineConfig, devices } from "@playwright/test";

/**
 * Design-system catalog suite: screenshots, axe and the production guard. It only runs inside the
 * pinned Playwright Docker image through `pnpm design-system:check` (scripts/design-system-check.mjs),
 * which also starts the servers. Baselines have no platform suffix because they only ever come from
 * that image. See docs/architecture/design-system.md (live catalog).
 */
export default defineConfig({
  testDir: "./e2e/design-system",
  snapshotPathTemplate:
    "{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}",
  // Missing baselines fail instead of being written; `--update-snapshots` on the CLI overrides this.
  updateSnapshots: "none",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // A flaky screenshot is a bug to fix, not to retry.
  retries: 0,
  // Strict on purpose: Playwright's default colour threshold (0.2) lets a one-token colour change pass, and 0 is noisier than the renderer allows.
  expect: { toHaveScreenshot: { threshold: 0.05, maxDiffPixels: 0 } },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.DESIGN_SYSTEM_BASE_URL ?? "http://localhost:3210",
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    {
      name: "ds-desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "ds-mobile",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
