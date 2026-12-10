// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const connect = vi.hoisted(() => vi.fn());
const captureException = vi.hoisted(() => vi.fn());
const prune = vi.hoisted(() => vi.fn());

vi.mock("@src/service/database.service", () => ({
  connect,
  getWebsiteDb: vi.fn(() => ({ marker: "db" })),
}));
vi.mock("@src/service/retention/likes-retention", () => ({
  pruneExpiredLikeVisitors: prune,
}));
vi.mock("@sentry/nextjs", () => ({ captureException }));

import { GET } from "./route";

const SECRET = "s3cret-value";
const req = (authorization?: string) =>
  new Request("http://x/api/cron/likes-retention", {
    headers: authorization ? { authorization } : {},
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", SECRET);
  connect.mockResolvedValue({});
  prune.mockResolvedValue({
    docsScanned: 2,
    docsModified: 1,
    visitorsRemoved: 3,
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/cron/likes-retention", () => {
  it.each([
    ["no header", undefined, SECRET],
    ["a wrong token", `Bearer nope`, SECRET],
    ["CRON_SECRET unset with Bearer undefined", "Bearer undefined", undefined],
    ["CRON_SECRET empty", "Bearer ", ""],
  ])("returns 401 and prunes nothing for %s", async (_name, header, secret) => {
    if (secret === undefined) vi.stubEnv("CRON_SECRET", undefined as never);
    else vi.stubEnv("CRON_SECRET", secret);
    const res = await GET(req(header));
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(connect).not.toHaveBeenCalled();
    expect(prune).not.toHaveBeenCalled();
  });

  it("returns 503 when the database is unavailable", async () => {
    connect.mockResolvedValue(undefined);
    const res = await GET(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(prune).not.toHaveBeenCalled();
  });

  it("prunes with apply and returns the summary", async () => {
    const res = await GET(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      docsScanned: 2,
      docsModified: 1,
      visitorsRemoved: 3,
    });
    expect(prune).toHaveBeenCalledWith(
      { marker: "db" },
      { now: expect.any(Date), apply: true },
    );
  });

  it("returns 500, logs and reports to Sentry when the prune throws", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const failure = new Error("boom");
    prune.mockRejectedValue(failure);
    const res = await GET(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(500);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(captureException).toHaveBeenCalledWith(failure);
    expect(consoleError.mock.calls[0][0]).toContain("[retention]");
    consoleError.mockRestore();
  });
});
