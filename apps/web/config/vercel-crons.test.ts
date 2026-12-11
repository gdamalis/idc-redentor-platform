// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
const vercel = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")) as {
  crons?: { path: string; schedule: string }[];
};

describe("vercel.json crons", () => {
  it("schedules the likes retention prune daily", () => {
    const cron = vercel.crons?.find(
      (c) => c.path === "/api/cron/likes-retention",
    );
    expect(cron).toBeDefined();
    // minute hour * * *  => once a day
    expect(cron?.schedule).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
  });

  it("points every cron at an existing route file", () => {
    for (const cron of vercel.crons ?? []) {
      const file = join(root, "src/app", cron.path, "route.ts");
      expect(existsSync(file), cron.path).toBe(true);
    }
  });
});
