// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { main, parseArgs, resolveTarget, type CliDeps } from "./data-retention";

const flags = (over: Partial<Parameters<typeof resolveTarget>[2]> = {}) => ({
  apply: false,
  production: false,
  ...over,
});

describe("parseArgs", () => {
  it("defaults to a dry run", () => {
    const parsed = parseArgs(["prune-likes"]);
    expect(parsed).toEqual({
      ok: true,
      command: "prune-likes",
      flags: { apply: false, production: false },
    });
  });
  it("reads --apply, --production, --email and --visitor-id", () => {
    expect(
      parseArgs([
        "erase",
        "--email",
        "a@b.co",
        "--visitor-id",
        "x",
        "--apply",
        "--production",
      ]),
    ).toEqual({
      ok: true,
      command: "erase",
      flags: { apply: true, production: true, email: "a@b.co", visitorId: "x" },
    });
  });
  it("rejects an unknown subcommand, an unknown flag and a missing command", () => {
    expect(parseArgs(["drop-everything"]).ok).toBe(false);
    expect(parseArgs(["prune-likes", "--force"]).ok).toBe(false);
    expect(parseArgs([]).ok).toBe(false);
  });
  it("rejects erase without an email or a visitor id", () => {
    expect(parseArgs(["erase"]).ok).toBe(false);
    expect(parseArgs(["erase", "--apply"]).ok).toBe(false);
  });
  it("rejects a flag that is missing its value", () => {
    expect(parseArgs(["erase", "--email"]).ok).toBe(false);
  });
});

describe("resolveTarget", () => {
  it("allows website-staging without --production", () => {
    expect(resolveTarget("website-staging", "prove", flags())).toEqual({
      ok: true,
      production: false,
    });
  });
  it("refuses bare website without --production", () => {
    expect(resolveTarget("website", "prune-likes", flags()).ok).toBe(false);
  });
  it("allows bare website with --production", () => {
    expect(
      resolveTarget("website", "contact-ttl", flags({ production: true })),
    ).toEqual({
      ok: true,
      production: true,
    });
  });
  it("refuses --production against a non-production name", () => {
    expect(
      resolveTarget(
        "website-staging",
        "prune-likes",
        flags({ production: true }),
      ).ok,
    ).toBe(false);
  });
  it("refuses prove on website even with --production", () => {
    expect(
      resolveTarget("website", "prove", flags({ production: true })).ok,
    ).toBe(false);
    expect(resolveTarget("website", "prove", flags()).ok).toBe(false);
  });
  it.each(["test", "admin", "website-prod", "local", ""])(
    "refuses %j",
    (name) => {
      expect(resolveTarget(name, "prune-likes", flags()).ok).toBe(false);
      expect(
        resolveTarget(name, "prune-likes", flags({ production: true })).ok,
      ).toBe(false);
    },
  );
});

describe("main guards", () => {
  const makeDeps = (over: Partial<CliDeps> = {}) => {
    const createClient = vi.fn();
    const deps: CliDeps = {
      env: { MONGODB_URI: "mongodb://localhost/website" },
      isTTY: false,
      createClient: createClient as unknown as CliDeps["createClient"],
      confirm: vi.fn(async () => false),
      log: vi.fn(),
      error: vi.fn(),
      ...over,
    };
    return { deps, createClient };
  };

  it("exits 2 when MONGODB_URI is unset, before connecting", async () => {
    const { deps, createClient } = makeDeps({ env: {} });
    expect(await main(["prune-likes"], deps)).toBe(2);
    expect(createClient).not.toHaveBeenCalled();
  });
  it("exits 2 on bare website without --production, before connecting", async () => {
    const { deps, createClient } = makeDeps();
    expect(await main(["prune-likes"], deps)).toBe(2);
    expect(createClient).not.toHaveBeenCalled();
  });
  it("exits 2 on usage errors", async () => {
    const { deps, createClient } = makeDeps();
    expect(await main(["erase"], deps)).toBe(2);
    expect(createClient).not.toHaveBeenCalled();
  });
  it("refuses --production --apply without a TTY before any client connects", async () => {
    const { deps, createClient } = makeDeps({ isTTY: false });
    expect(
      await main(["backfill-likes", "--production", "--apply"], deps),
    ).toBe(2);
    expect(createClient).not.toHaveBeenCalled();
    expect(deps.confirm).not.toHaveBeenCalled();
  });
  it("refuses --production --apply when the prompt is not answered with website", async () => {
    const { deps, createClient } = makeDeps({
      isTTY: true,
      confirm: vi.fn(async () => false),
    });
    expect(
      await main(["backfill-likes", "--production", "--apply"], deps),
    ).toBe(2);
    expect(createClient).not.toHaveBeenCalled();
  });
  it("never asks for confirmation on a production dry run", async () => {
    const { deps } = makeDeps({
      createClient: vi.fn(() => {
        throw new Error("stop-after-guards");
      }) as unknown as CliDeps["createClient"],
    });
    await main(["contact-ttl", "--production"], deps).catch(() => undefined);
    expect(deps.confirm).not.toHaveBeenCalled();
  });
});
