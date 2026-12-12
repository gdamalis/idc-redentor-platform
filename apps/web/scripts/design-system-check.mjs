// Runs the design-system catalog checks (screenshots, axe, production guard) in the pinned
// Playwright Docker image, against `next start` servers built from the existing production build.
// Usage (from apps/web): node scripts/design-system-check.mjs [--update-snapshots] [playwright args]
// See docs/architecture/design-system.md (live catalog).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createConnection } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_APP_PORT = 3210;
const DEFAULT_PROD_PORT = 3211;
const READY_TIMEOUT_MS = 60_000;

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

/** A stale server on the port would be tested instead of this build, so refuse to start. */
function isPortInUse(port) {
  return new Promise((done) => {
    const socket = createConnection({ port, host: "127.0.0.1" });
    socket.once("connect", () => {
      socket.destroy();
      done(true);
    });
    socket.once("error", () => done(false));
  });
}

async function waitFor(url, expectedStatus) {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { redirect: "manual" });
      if (response.status === expectedStatus) return;
    } catch {
      // server not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(
    `${url} did not answer ${expectedStatus} within ${READY_TIMEOUT_MS / 1000}s`,
  );
}

/** The last output of each server, shown when one fails to start. */
const serverOutput = [];

function startServer(webDir, port, extraEnv) {
  const env = { ...process.env };
  delete env.VERCEL_ENV;
  delete env.VERCEL_TARGET_ENV;
  Object.assign(env, extraEnv);
  const server = spawn(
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
  const remember = (chunk) => {
    serverOutput.push(`[:${port}] ${chunk}`);
    if (serverOutput.length > 40) serverOutput.shift();
  };
  server.stdout.on("data", remember);
  server.stderr.on("data", remember);
  return server;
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

  const appPort = Number(
    process.env.DESIGN_SYSTEM_APP_PORT ?? DEFAULT_APP_PORT,
  );
  const prodPort = Number(
    process.env.DESIGN_SYSTEM_PROD_PORT ?? DEFAULT_PROD_PORT,
  );
  for (const port of [appPort, prodPort]) {
    if (await isPortInUse(port)) {
      fail(
        `port ${port} is already in use; stop the other server (or set DESIGN_SYSTEM_APP_PORT / DESIGN_SYSTEM_PROD_PORT)`,
      );
    }
  }
  const servers = [
    startServer(webDir, appPort, {}),
    startServer(webDir, prodPort, { VERCEL_ENV: "production" }),
  ];
  const stop = () => servers.forEach((server) => server.kill("SIGTERM"));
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
    await waitFor(`http://localhost:${appPort}/design-system`, 200);
    await waitFor(`http://localhost:${prodPort}/design-system`, 404);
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
    stop();
  }
  process.exit(exitCode);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
