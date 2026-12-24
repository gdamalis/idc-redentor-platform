// Runs the design-system catalog checks (screenshots, axe, production guard) in the pinned
// Playwright Docker image, against `next start` servers built from the existing production build.
// Usage (from apps/web): node scripts/design-system-check.mjs [--update-snapshots] [playwright args]
// See docs/architecture/design-system.md (live catalog).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const READY_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 500;
const MAX_PORT_ATTEMPTS = 5;
const READY_PATTERN = /Ready in\b/;
const EADDRINUSE_PATTERN = /EADDRINUSE/;

// WHATWG / Next.js reserved ports >= 1024 (from next/dist/lib/helpers/get-reserved-port.js).
const RESERVED_PORTS = new Set([
  1719, 1720, 1723, 2049, 3659, 4045, 5060, 5061, 6000, 6566, 6665, 6666, 6667,
  6668, 6669, 6697, 10080,
]);

/** @param {string} version */
export function playwrightImage(version) {
  return `mcr.microsoft.com/playwright:v${version}-noble`;
}

/** The exact `@playwright/test` version pinned in the root package.json. */
export function readRootPlaywrightVersion(repoRoot) {
  const pkg = JSON.parse(
    readFileSync(resolve(repoRoot, "package.json"), "utf8"),
  );
  return pkg.devDependencies["@playwright/test"];
}

/**
 * Returns true if the port is privileged (<= 1024) or on the WHATWG/Next.js reserved-port list.
 * @param {number} port
 */
export function isReservedPort(port) {
  return port <= 1024 || RESERVED_PORTS.has(port);
}

/**
 * Parses an optional explicit port override from the environment.
 * Unset / empty returns `{ ok: true, port: null }` so callers auto-pick an ephemeral port.
 * @param {string | null | undefined} raw
 * @param {string} name
 * @returns {{ ok: true, port: number | null } | { ok: false, error: string }}
 */
export function parseExplicitPort(raw, name) {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, port: null };
  }
  const text = String(raw);
  if (!/^\d+$/.test(text)) {
    return {
      ok: false,
      error: `${name} must be an integer between 1 and 65535 (got "${raw}")`,
    };
  }
  const port = Number.parseInt(text, 10);
  if (port < 1 || port > 65535) {
    return {
      ok: false,
      error: `${name} must be an integer between 1 and 65535 (got "${raw}")`,
    };
  }
  return { ok: true, port };
}

/**
 * @param {number} appPort
 * @param {number} prodPort
 */
export function formatPortsMessage(appPort, prodPort) {
  return `design-system-check: using app port ${appPort}, prod port ${prodPort}`;
}

function bindProbe(host) {
  return new Promise((resolvePromise, reject) => {
    const server = createServer();
    server.unref();
    server.once("error", reject);
    server.listen({ host, port: 0, exclusive: true }, () => {
      const address = server.address();
      if (typeof address !== "object" || address === null) {
        server.close(() => reject(new Error("could not read probe port")));
        return;
      }
      resolvePromise({ server, port: address.port });
    });
  });
}

function closeProbe(server) {
  return new Promise((resolvePromise) => {
    server.close(() => resolvePromise(undefined));
  });
}

/**
 * Asks the OS for `count` distinct, unprivileged, non-reserved free ports by holding temporary
 * TCP probe servers open simultaneously until all ports are collected, then closing every probe.
 * @param {number} count
 * @param {{ host?: string, exclude?: Iterable<number>, maxAttempts?: number }} [options]
 * @returns {Promise<number[]>}
 */
export async function allocateFreePorts(count, options = {}) {
  const { host = "0.0.0.0", exclude = new Set(), maxAttempts = 20 } = options;
  if (count <= 0) return [];
  const probes = [];
  const ports = [];
  const seen = new Set(exclude);
  try {
    let attempts = 0;
    while (ports.length < count) {
      if (attempts >= maxAttempts) {
        throw new Error(
          `could not allocate ${count} free port(s) on ${host} after ${maxAttempts} attempts`,
        );
      }
      attempts += 1;
      const probe = await bindProbe(host);
      probes.push(probe.server);
      if (isReservedPort(probe.port) || seen.has(probe.port)) {
        continue;
      }
      seen.add(probe.port);
      ports.push(probe.port);
    }
    return ports;
  } finally {
    await Promise.all(probes.map(closeProbe));
  }
}

/**
 * @param {{ repoRoot: string, version: string, uid: number, gid: number, appPort: number,
 *   prodPort: number, update: boolean, ci: boolean, extraArgs?: string[] }} options
 */
export function buildDockerArgs(options) {
  const {
    repoRoot,
    version,
    uid,
    gid,
    appPort,
    prodPort,
    update,
    ci,
    extraArgs = [],
  } = options;
  return [
    "run",
    "--rm",
    "--platform",
    "linux/amd64",
    "--ipc=host",
    "--add-host=host.docker.internal:host-gateway",
    "--user",
    `${uid}:${gid}`,
    "-e",
    "HOME=/tmp",
    ...(ci ? ["-e", "CI"] : []),
    "-e",
    `DESIGN_SYSTEM_BASE_URL=http://host.docker.internal:${appPort}`,
    "-e",
    `DESIGN_SYSTEM_PROD_BASE_URL=http://host.docker.internal:${prodPort}`,
    "-v",
    `${repoRoot}:${repoRoot}`,
    "-w",
    `${repoRoot}/apps/web`,
    playwrightImage(version),
    "node",
    "node_modules/@playwright/test/cli.js",
    "test",
    "--config",
    "playwright.design-system.config.ts",
    ...(update ? ["--update-snapshots"] : []),
    ...extraArgs,
  ];
}

function fail(message) {
  console.error(`design-system-check: ${message}`);
  process.exit(1);
}

function hasDocker() {
  return spawnSync("docker", ["--version"], { stdio: "ignore" }).status === 0;
}

/**
 * Probes whether `0.0.0.0:<port>` is already bound without connecting to or sending requests to
 * any existing HTTP server.
 * @param {number} port
 * @param {string} [host]
 */
function isPortInUse(port, host = "0.0.0.0") {
  return new Promise((done) => {
    const probe = createServer();
    probe.unref();
    probe.once("error", (error) => {
      done(error?.code === "EADDRINUSE" || error?.code === "EACCES");
    });
    probe.listen({ host, port, exclusive: true }, () => {
      probe.close(() => done(false));
    });
  });
}

function hasChildExited(server, exitInfo) {
  return (
    exitInfo.exited || server.exitCode !== null || server.signalCode !== null
  );
}

function formatExitDetail(exitInfo) {
  if (exitInfo.error) return exitInfo.error.message;
  if (exitInfo.signal) return `signal ${exitInfo.signal}`;
  return `exit code ${exitInfo.code ?? "unknown"}`;
}

function sleepOrExit(ms, exitPromise) {
  return new Promise((resolvePromise) => {
    const timer = setTimeout(() => resolvePromise(undefined), ms);
    timer.unref();
    exitPromise.then(() => {
      clearTimeout(timer);
      resolvePromise(undefined);
    });
  });
}

/**
 * Spawns and verifies a server child, gating HTTP readiness polling on the child emitting its
 * own listening marker (`readyPattern`) while remaining alive. Retries on a fresh ephemeral port
 * only for auto-picked ports (`port === null`) when the child fails with `EADDRINUSE`.
 *
 * @param {{
 *   port: number | null,
 *   initialPort?: number | null,
 *   expectedStatus: number,
 *   spawnServer: (port: number) => import("node:child_process").ChildProcess,
 *   claimedPorts?: Set<number>,
 *   runningServers?: Set<import("node:child_process").ChildProcess>,
 *   allocatePort?: (exclude: Set<number>) => Promise<number>,
 *   checkPortInUse?: (port: number) => Promise<boolean>,
 *   probePath?: string,
 *   probeHost?: string,
 *   readyPattern?: RegExp,
 *   readyTimeoutMs?: number,
 *   pollIntervalMs?: number,
 *   maxAttempts?: number,
 *   onOutput?: (port: number, chunk: string) => void,
 * }} options
 * @returns {Promise<
 *   | { ok: true, port: number, server: import("node:child_process").ChildProcess }
 *   | { ok: false, port: number, reason: "port-in-use" | "child-exited" | "timeout", message: string }
 * >}
 */
export async function startVerifiedServer(options) {
  const {
    port,
    initialPort = null,
    expectedStatus,
    spawnServer,
    claimedPorts = new Set(),
    runningServers,
    allocatePort = async (exclude) => {
      const [allocated] = await allocateFreePorts(1, { exclude });
      return allocated;
    },
    checkPortInUse = isPortInUse,
    probePath = "/design-system",
    probeHost = "127.0.0.1",
    readyPattern = READY_PATTERN,
    readyTimeoutMs = READY_TIMEOUT_MS,
    pollIntervalMs = POLL_INTERVAL_MS,
    maxAttempts = MAX_PORT_ATTEMPTS,
    onOutput,
  } = options;

  const isExplicit = port !== null;
  if (isExplicit) {
    if (await checkPortInUse(port)) {
      return {
        ok: false,
        port,
        reason: "port-in-use",
        message: `port ${port} is already in use; stop the other server (or unset DESIGN_SYSTEM_APP_PORT / DESIGN_SYSTEM_PROD_PORT)`,
      };
    }
  }

  const totalAttempts = isExplicit ? 1 : maxAttempts;

  for (let attempt = 0; attempt < totalAttempts; attempt += 1) {
    const candidatePort = isExplicit
      ? port
      : attempt === 0 && initialPort !== null
        ? initialPort
        : await allocatePort(claimedPorts);
    claimedPorts.add(candidatePort);

    const server = spawnServer(candidatePort);
    runningServers?.add(server);

    const exitInfo = {
      exited: false,
      code: null,
      signal: null,
      error: null,
    };
    let stdoutText = "";
    let combinedOutput = "";
    /** @type {AbortController | null} */
    let activeFetchController = null;
    /** @type {(() => void) | null} */
    let notifyReady = null;

    let resolveExit;
    const exitPromise = new Promise((resolvePromise) => {
      resolveExit = resolvePromise;
    });

    let resolveClose;
    const closePromise = new Promise((resolvePromise) => {
      resolveClose = resolvePromise;
    });

    const markExited = (patch) => {
      if (exitInfo.exited) return;
      Object.assign(exitInfo, patch, { exited: true });
      runningServers?.delete(server);
      activeFetchController?.abort();
      resolveExit(undefined);
    };

    server.once("exit", (code, signal) => markExited({ code, signal }));
    server.once("error", (error) => {
      markExited({ error });
      resolveClose(undefined);
    });
    server.once("close", () => resolveClose(undefined));

    const handleChunk = (isStdout) => (chunk) => {
      const text = String(chunk);
      combinedOutput += text;
      if (isStdout) {
        stdoutText += text;
        if (readyPattern.test(stdoutText)) {
          notifyReady?.();
        }
      }
      onOutput?.(candidatePort, text);
    };
    server.stdout?.on("data", handleChunk(true));
    server.stderr?.on("data", handleChunk(false));

    const deadline = Date.now() + readyTimeoutMs;

    // Phase 1: wait for this child process to confirm it bound its own port.
    const readyOutcome = await new Promise((resolvePromise) => {
      if (readyPattern.test(stdoutText)) {
        resolvePromise("ready");
        return;
      }
      if (hasChildExited(server, exitInfo)) {
        resolvePromise("exited");
        return;
      }
      const remaining = Math.max(0, deadline - Date.now());
      const timer = setTimeout(() => {
        notifyReady = null;
        resolvePromise("timeout");
      }, remaining);
      timer.unref();

      notifyReady = () => {
        clearTimeout(timer);
        notifyReady = null;
        resolvePromise("ready");
      };

      exitPromise.then(() => {
        clearTimeout(timer);
        notifyReady = null;
        resolvePromise("exited");
      });
    });

    if (readyOutcome === "exited") {
      // Wait briefly for stdio streams to finish draining so stderr carries EADDRINUSE if any.
      await Promise.race([
        closePromise,
        new Promise((resolvePromise) => {
          const timer = setTimeout(() => resolvePromise(undefined), 500);
          timer.unref();
        }),
      ]);
      if (EADDRINUSE_PATTERN.test(combinedOutput)) {
        if (!isExplicit && attempt + 1 < totalAttempts) {
          continue;
        }
        return {
          ok: false,
          port: candidatePort,
          reason: "port-in-use",
          message: `port ${candidatePort} is already in use`,
        };
      }
      return {
        ok: false,
        port: candidatePort,
        reason: "child-exited",
        message: `server on port ${candidatePort} exited before becoming ready (${formatExitDetail(exitInfo)})`,
      };
    }

    if (readyOutcome === "timeout") {
      server.kill("SIGTERM");
      return {
        ok: false,
        port: candidatePort,
        reason: "timeout",
        message: `server on port ${candidatePort} did not become ready within ${readyTimeoutMs / 1000}s`,
      };
    }

    // Phase 2: poll our child over 127.0.0.1 while continuously verifying the child stays alive.
    const url = `http://${probeHost}:${candidatePort}${probePath}`;
    while (Date.now() < deadline) {
      if (hasChildExited(server, exitInfo)) {
        return {
          ok: false,
          port: candidatePort,
          reason: "child-exited",
          message: `server on port ${candidatePort} exited during readiness check (${formatExitDetail(exitInfo)})`,
        };
      }

      const controller = new AbortController();
      activeFetchController = controller;
      const requestTimeoutMs = Math.max(
        1,
        Math.min(5_000, deadline - Date.now()),
      );
      const requestTimer = setTimeout(
        () => controller.abort(),
        requestTimeoutMs,
      );
      requestTimer.unref();

      try {
        const response = await fetch(url, {
          redirect: "manual",
          signal: controller.signal,
        });
        clearTimeout(requestTimer);
        activeFetchController = null;
        void response.body?.cancel?.().catch(() => {});
        if (hasChildExited(server, exitInfo)) {
          return {
            ok: false,
            port: candidatePort,
            reason: "child-exited",
            message: `server on port ${candidatePort} exited during readiness check (${formatExitDetail(exitInfo)})`,
          };
        }
        if (response.status === expectedStatus) {
          return { ok: true, port: candidatePort, server };
        }
      } catch {
        clearTimeout(requestTimer);
        activeFetchController = null;
        if (hasChildExited(server, exitInfo)) {
          return {
            ok: false,
            port: candidatePort,
            reason: "child-exited",
            message: `server on port ${candidatePort} exited during readiness check (${formatExitDetail(exitInfo)})`,
          };
        }
      }

      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      await sleepOrExit(Math.min(pollIntervalMs, remaining), exitPromise);
    }

    if (hasChildExited(server, exitInfo)) {
      return {
        ok: false,
        port: candidatePort,
        reason: "child-exited",
        message: `server on port ${candidatePort} exited during readiness check (${formatExitDetail(exitInfo)})`,
      };
    }

    server.kill("SIGTERM");
    return {
      ok: false,
      port: candidatePort,
      reason: "timeout",
      message: `${url} did not answer ${expectedStatus} within ${readyTimeoutMs / 1000}s`,
    };
  }

  return {
    ok: false,
    port: port ?? 0,
    reason: "port-in-use",
    message: `could not bind a free port after ${totalAttempts} attempts`,
  };
}

/** The last output of each server, shown when one fails to start. */
const serverOutput = [];

function rememberOutput(port, chunk) {
  serverOutput.push(`[:${port}] ${chunk}`);
  if (serverOutput.length > 40) serverOutput.shift();
}

function startServer(webDir, port, extraEnv) {
  const env = { ...process.env };
  delete env.VERCEL_ENV;
  delete env.VERCEL_TARGET_ENV;
  Object.assign(env, extraEnv);
  return spawn(
    process.execPath,
    [
      resolve(webDir, "node_modules/next/dist/bin/next"),
      "start",
      "-H",
      "0.0.0.0",
      "-p",
      String(port),
    ],
    { cwd: webDir, env, stdio: ["ignore", "pipe", "pipe"] },
  );
}

async function stopServersAndWait(runningServers, timeoutMs = 2_000) {
  const pending = [];
  for (const server of runningServers) {
    if (server.exitCode !== null || server.signalCode !== null) continue;
    pending.push(
      new Promise((resolvePromise) => {
        const timer = setTimeout(() => {
          server.kill("SIGKILL");
          resolvePromise(undefined);
        }, timeoutMs);
        timer.unref();
        server.once("exit", () => {
          clearTimeout(timer);
          resolvePromise(undefined);
        });
        server.kill("SIGTERM");
      }),
    );
  }
  await Promise.all(pending);
}

async function main() {
  const webDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const repoRoot = resolve(webDir, "../..");
  const update = process.argv.includes("--update-snapshots");

  if (!existsSync(resolve(webDir, ".next/BUILD_ID"))) {
    fail(
      "no production build found. Build first: pnpm --filter @idcr/web build",
    );
  }
  if (!hasDocker()) {
    fail(
      "docker is not on PATH. Install Docker; see docs/architecture/design-system.md",
    );
  }

  const parsedApp = parseExplicitPort(
    process.env.DESIGN_SYSTEM_APP_PORT,
    "DESIGN_SYSTEM_APP_PORT",
  );
  if (!parsedApp.ok) fail(parsedApp.error);

  const parsedProd = parseExplicitPort(
    process.env.DESIGN_SYSTEM_PROD_PORT,
    "DESIGN_SYSTEM_PROD_PORT",
  );
  if (!parsedProd.ok) fail(parsedProd.error);

  if (
    parsedApp.port !== null &&
    parsedProd.port !== null &&
    parsedApp.port === parsedProd.port
  ) {
    fail(
      `DESIGN_SYSTEM_APP_PORT and DESIGN_SYSTEM_PROD_PORT must differ (both were ${parsedApp.port})`,
    );
  }

  const claimedPorts = new Set();
  if (parsedApp.port !== null) claimedPorts.add(parsedApp.port);
  if (parsedProd.port !== null) claimedPorts.add(parsedProd.port);

  const autoSlots =
    (parsedApp.port === null ? 1 : 0) + (parsedProd.port === null ? 1 : 0);
  const initialFreePorts =
    autoSlots > 0
      ? await allocateFreePorts(autoSlots, { exclude: claimedPorts })
      : [];
  let freeIndex = 0;
  const initialAppPort =
    parsedApp.port === null ? initialFreePorts[freeIndex++] : null;
  const initialProdPort =
    parsedProd.port === null ? initialFreePorts[freeIndex++] : null;
  if (initialAppPort !== null) claimedPorts.add(initialAppPort);
  if (initialProdPort !== null) claimedPorts.add(initialProdPort);

  let allocQueue = Promise.resolve();
  const allocateUniquePort = (exclude) => {
    const next = allocQueue.then(async () => {
      const [allocated] = await allocateFreePorts(1, { exclude });
      exclude.add(allocated);
      return allocated;
    });
    allocQueue = next.catch(() => {});
    return next;
  };

  const runningServers = new Set();
  const stop = () => {
    for (const server of runningServers) {
      server.kill("SIGTERM");
    }
  };
  // Stop the servers on any way out, not only on Ctrl-C, so none is left holding a port.
  process.on("exit", stop);
  for (const [signal, code] of [
    ["SIGINT", 130],
    ["SIGTERM", 143],
  ]) {
    process.on(signal, () => process.exit(code));
  }

  let exitCode = 1;
  try {
    const [appResult, prodResult] = await Promise.all([
      startVerifiedServer({
        port: parsedApp.port,
        initialPort: initialAppPort,
        expectedStatus: 200,
        spawnServer: (port) => startServer(webDir, port, {}),
        claimedPorts,
        runningServers,
        allocatePort: allocateUniquePort,
        onOutput: rememberOutput,
      }),
      startVerifiedServer({
        port: parsedProd.port,
        initialPort: initialProdPort,
        expectedStatus: 404,
        spawnServer: (port) =>
          startServer(webDir, port, { VERCEL_ENV: "production" }),
        claimedPorts,
        runningServers,
        allocatePort: allocateUniquePort,
        onOutput: rememberOutput,
      }),
    ]);

    if (!appResult.ok) {
      throw new Error(appResult.message);
    }
    if (!prodResult.ok) {
      throw new Error(prodResult.message);
    }

    const appPort = appResult.port;
    const prodPort = prodResult.port;
    console.log(formatPortsMessage(appPort, prodPort));

    const args = buildDockerArgs({
      repoRoot,
      version: readRootPlaywrightVersion(repoRoot),
      uid: process.getuid?.() ?? 1000,
      gid: process.getgid?.() ?? 1000,
      appPort,
      prodPort,
      update,
      ci: Boolean(process.env.CI),
      // e.g. a spec file or `--grep`, to run a subset.
      extraArgs: process.argv
        .slice(2)
        .filter((arg) => arg !== "--update-snapshots"),
    });
    exitCode = await new Promise((done) => {
      spawn("docker", args, { stdio: "inherit" }).on("exit", (code) =>
        done(code ?? 1),
      );
    });
  } catch (error) {
    console.error(`design-system-check: ${error.message}`);
    if (serverOutput.length > 0) {
      console.error(`server output:\n${serverOutput.join("")}`);
    }
  } finally {
    await stopServersAndWait(runningServers);
  }
  process.exit(exitCode);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
