// @vitest-environment node
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  allocateFreePorts,
  buildDockerArgs,
  formatPortsMessage,
  isReservedPort,
  parseExplicitPort,
  playwrightImage,
  readRootPlaywrightVersion,
  startVerifiedServer,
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

/** @type {Array<() => Promise<void> | void>} */
const cleanups = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    const fn = cleanups.pop();
    await fn?.();
  }
});

/**
 * Starts a real HTTP server on 0.0.0.0:0 (or a specified port) and registers cleanup.
 * @param {(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, count: number) => void} handler
 * @param {number} [port]
 */
function startDecoyHttpServer(handler, port = 0) {
  return new Promise((resolvePromise, reject) => {
    let hits = 0;
    const server = createHttpServer((req, res) => {
      hits += 1;
      handler(req, res, hits);
    });
    server.once("error", reject);
    server.listen(port, "0.0.0.0", () => {
      const address = server.address();
      if (typeof address !== "object" || address === null) {
        server.close(() => reject(new Error("could not read decoy port")));
        return;
      }
      cleanups.push(
        () => new Promise((done) => server.close(() => done(undefined))),
      );
      resolvePromise({
        port: address.port,
        getHits: () => hits,
      });
    });
  });
}

/**
 * Spawns a tiny Node child process that attempts to bind `0.0.0.0:<port>` and serve `expectedStatus`
 * on `/design-system`, logging `✓ Ready in 10ms` only after `listening`. On `EADDRINUSE`, prints
 * the error to stderr and exits 1 (matching Next.js `start-server.js`).
 */
function spawnBindChild(port, status = 200) {
  const script = `
    const http = require("node:http");
    const server = http.createServer((req, res) => {
      res.writeHead(${status});
      res.end("ok");
    });
    server.on("error", (err) => {
      console.error("Failed to start server", err);
      process.exit(1);
    });
    server.listen(${port}, "0.0.0.0", () => {
      console.log("✓ Ready in 10ms");
    });
    process.on("SIGTERM", () => {
      server.close(() => process.exit(0));
    });
  `;
  const child = spawn(process.execPath, ["-e", script], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  cleanups.push(
    () =>
      new Promise((done) => {
        if (child.exitCode !== null || child.signalCode !== null) {
          done(undefined);
          return;
        }
        child.once("exit", () => done(undefined));
        child.kill("SIGTERM");
      }),
  );
  return child;
}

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

describe("parseExplicitPort", () => {
  it("returns null port for unset or empty values so callers auto-pick", () => {
    expect(parseExplicitPort(undefined, "DESIGN_SYSTEM_APP_PORT")).toEqual({
      ok: true,
      port: null,
    });
    expect(parseExplicitPort("", "DESIGN_SYSTEM_APP_PORT")).toEqual({
      ok: true,
      port: null,
    });
    expect(parseExplicitPort(null, "DESIGN_SYSTEM_APP_PORT")).toEqual({
      ok: true,
      port: null,
    });
  });

  it("parses valid base-10 integers in 1..65535", () => {
    expect(parseExplicitPort("1", "DESIGN_SYSTEM_APP_PORT")).toEqual({
      ok: true,
      port: 1,
    });
    expect(parseExplicitPort("41234", "DESIGN_SYSTEM_APP_PORT")).toEqual({
      ok: true,
      port: 41234,
    });
    expect(parseExplicitPort("65535", "DESIGN_SYSTEM_PROD_PORT")).toEqual({
      ok: true,
      port: 65535,
    });
  });

  it("rejects out-of-range, non-numeric, fractional, and padded values", () => {
    for (const bad of [
      "0",
      "65536",
      "-1",
      "3210.5",
      "abc",
      "3210px",
      " 3210 ",
    ]) {
      const result = parseExplicitPort(bad, "DESIGN_SYSTEM_APP_PORT");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain("DESIGN_SYSTEM_APP_PORT");
      }
    }
  });
});

describe("isReservedPort", () => {
  it("flags privileged ports (<= 1024) as reserved", () => {
    expect(isReservedPort(0)).toBe(true);
    expect(isReservedPort(80)).toBe(true);
    expect(isReservedPort(443)).toBe(true);
    expect(isReservedPort(1024)).toBe(true);
  });

  it("flags all 17 WHATWG/Next.js reserved ports >= 1024", () => {
    const reserved = [
      1719, 1720, 1723, 2049, 3659, 4045, 5060, 5061, 6000, 6566, 6665, 6666,
      6667, 6668, 6669, 6697, 10080,
    ];
    for (const port of reserved) {
      expect(isReservedPort(port)).toBe(true);
    }
  });

  it("allows normal unprivileged non-reserved ports", () => {
    expect(isReservedPort(1025)).toBe(false);
    expect(isReservedPort(3000)).toBe(false);
    expect(isReservedPort(40123)).toBe(false);
    expect(isReservedPort(65535)).toBe(false);
  });
});

describe("allocateFreePorts", () => {
  it("allocates distinct unprivileged non-reserved ports and closes its probe sockets", async () => {
    const ports = await allocateFreePorts(2);
    expect(ports).toHaveLength(2);
    expect(new Set(ports).size).toBe(2);
    for (const port of ports) {
      expect(port).toBeGreaterThan(1024);
      expect(port).toBeLessThanOrEqual(65535);
      expect(isReservedPort(port)).toBe(false);
    }

    // Confirm probe sockets were closed by binding both returned ports on 0.0.0.0.
    for (const port of ports) {
      await new Promise((resolvePromise, reject) => {
        const server = createTcpServer();
        server.once("error", reject);
        server.listen({ host: "0.0.0.0", port, exclusive: true }, () => {
          server.close(() => resolvePromise(undefined));
        });
      });
    }
  });

  it("never returns ports held by active listeners or listed in exclude", async () => {
    const busy1 = await startDecoyHttpServer((_req, res) => {
      res.writeHead(200);
      res.end();
    });
    const busy2 = await startDecoyHttpServer((_req, res) => {
      res.writeHead(404);
      res.end();
    });
    const excluded = new Set([busy1.port, busy2.port, 3210, 3211]);

    const ports = await allocateFreePorts(2, { exclude: excluded });
    expect(ports).toHaveLength(2);
    expect(new Set(ports).size).toBe(2);
    for (const port of ports) {
      expect(excluded.has(port)).toBe(false);
    }
  });
});

describe("formatPortsMessage", () => {
  it("prints both chosen ports in the expected log format", () => {
    expect(formatPortsMessage(41001, 41002)).toBe(
      "design-system-check: using app port 41001, prod port 41002",
    );
  });
});

describe("startVerifiedServer", () => {
  it("refuses an explicit busy port immediately with zero HTTP hits to the existing server", async () => {
    const decoy = await startDecoyHttpServer((_req, res) => {
      res.writeHead(200);
      res.end("decoy");
    });
    let spawnCount = 0;

    const result = await startVerifiedServer({
      port: decoy.port,
      expectedStatus: 200,
      spawnServer: (port) => {
        spawnCount += 1;
        return spawnBindChild(port, 200);
      },
      readyTimeoutMs: 5_000,
      pollIntervalMs: 50,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("port-in-use");
      expect(result.port).toBe(decoy.port);
    }
    expect(spawnCount).toBe(0);
    expect(decoy.getHits()).toBe(0);
  });

  it("retries on a fresh ephemeral port after a TOCTOU EADDRINUSE race with zero decoy hits", async () => {
    const decoy = await startDecoyHttpServer((_req, res) => {
      res.writeHead(200);
      res.end("decoy");
    });
    const claimedPorts = new Set([decoy.port]);
    const runningServers = new Set();
    const attemptedPorts = [];

    const result = await startVerifiedServer({
      port: null,
      initialPort: decoy.port,
      expectedStatus: 200,
      claimedPorts,
      runningServers,
      spawnServer: (port) => {
        attemptedPorts.push(port);
        return spawnBindChild(port, 200);
      },
      readyTimeoutMs: 5_000,
      pollIntervalMs: 50,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.port).not.toBe(decoy.port);
      expect(attemptedPorts[0]).toBe(decoy.port);
      expect(attemptedPorts).toHaveLength(2);
      expect(runningServers.has(result.server)).toBe(true);
      expect(runningServers.size).toBe(1);
    }
    expect(decoy.getHits()).toBe(0);
  });

  it("fails immediately without retrying when the child crashes for a non-EADDRINUSE reason", async () => {
    let spawnCount = 0;

    const result = await startVerifiedServer({
      port: null,
      expectedStatus: 200,
      spawnServer: () => {
        spawnCount += 1;
        const child = spawn(
          process.execPath,
          ["-e", 'console.error("missing .next build"); process.exit(1);'],
          { stdio: ["ignore", "pipe", "pipe"] },
        );
        return child;
      },
      readyTimeoutMs: 5_000,
      pollIntervalMs: 50,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("child-exited");
    }
    expect(spawnCount).toBe(1);
  });

  it("fails without accepting another server when the child exits during the HTTP probe", async () => {
    // Decoy answers 503 first (keeping the probe retrying) then 200 later.
    // Our fake child logs "Ready in" without owning the port, then exits before a 200 can land.
    const decoy = await startDecoyHttpServer((_req, res, count) => {
      if (count === 1) {
        setTimeout(() => {
          res.writeHead(503);
          res.end("not ready");
        }, 120);
        return;
      }
      res.writeHead(200);
      res.end("wrong server");
    });

    const result = await startVerifiedServer({
      port: null,
      initialPort: decoy.port,
      expectedStatus: 200,
      spawnServer: () =>
        spawn(
          process.execPath,
          [
            "-e",
            'console.log("✓ Ready in 5ms"); setTimeout(() => process.exit(1), 40);',
          ],
          { stdio: ["ignore", "pipe", "pipe"] },
        ),
      readyTimeoutMs: 5_000,
      pollIntervalMs: 50,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("child-exited");
    }
  });
});
