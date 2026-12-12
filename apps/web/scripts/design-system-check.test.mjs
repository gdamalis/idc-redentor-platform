import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildDockerArgs,
  playwrightImage,
  readRootPlaywrightVersion,
} from "./design-system-check.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../../..");

const options = {
  repoRoot: "/work/repo",
  version: "1.61.0",
  uid: 1000,
  gid: 1001,
  appPort: 3210,
  prodPort: 3211,
  update: false,
  ci: false,
};

describe("playwrightImage", () => {
  it("derives the official image tag from the version", () => {
    expect(playwrightImage("1.61.0")).toBe(
      "mcr.microsoft.com/playwright:v1.61.0-noble",
    );
  });
});

describe("buildDockerArgs", () => {
  const args = buildDockerArgs(options);

  it("pins the platform and shares host IPC for Chromium", () => {
    expect(args.slice(0, 2)).toEqual(["run", "--rm"]);
    expect(args).toContain("--ipc=host");
    expect(args.join(" ")).toContain("--platform linux/amd64");
  });

  it("reaches the host servers through host.docker.internal", () => {
    expect(args.join(" ")).toContain(
      "--add-host=host.docker.internal:host-gateway",
    );
    expect(args).toContain(
      "DESIGN_SYSTEM_BASE_URL=http://host.docker.internal:3210",
    );
    expect(args).toContain(
      "DESIGN_SYSTEM_PROD_BASE_URL=http://host.docker.internal:3211",
    );
  });

  it("runs as the host user so files written to the repo stay owned by it", () => {
    expect(args.join(" ")).toContain("--user 1000:1001");
  });

  it("mounts the repo at its own path and works in apps/web", () => {
    expect(args.join(" ")).toContain("-v /work/repo:/work/repo");
    expect(args.join(" ")).toContain("-w /work/repo/apps/web");
  });

  it("uses the pinned image and the Playwright CLI with the design-system config", () => {
    const image = args.indexOf("mcr.microsoft.com/playwright:v1.61.0-noble");
    expect(image).toBeGreaterThan(0);
    expect(args.slice(image + 1)).toEqual([
      "node",
      "node_modules/@playwright/test/cli.js",
      "test",
      "--config",
      "playwright.design-system.config.ts",
    ]);
  });

  it("passes --update-snapshots only in update mode", () => {
    expect(args).not.toContain("--update-snapshots");
    expect(buildDockerArgs({ ...options, update: true })).toContain(
      "--update-snapshots",
    );
  });

  it("appends extra Playwright arguments last", () => {
    const withExtra = buildDockerArgs({
      ...options,
      extraArgs: ["--grep", "badge"],
    });
    expect(withExtra.slice(-2)).toEqual(["--grep", "badge"]);
  });

  it("forwards CI only when set", () => {
    expect(args).not.toContain("CI");
    expect(buildDockerArgs({ ...options, ci: true })).toContain("CI");
  });
});

describe("@playwright/test version", () => {
  it("is pinned exactly at the root and @idcr/web resolves the same version", () => {
    const rootPin = readRootPlaywrightVersion(repoRoot);
    expect(rootPin).toMatch(/^\d+\.\d+\.\d+$/);
    const resolved = JSON.parse(
      readFileSync(
        resolve(here, "../node_modules/@playwright/test/package.json"),
        "utf8",
      ),
    ).version;
    expect(resolved).toBe(rootPin);
  });
});
