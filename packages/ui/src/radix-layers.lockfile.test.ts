// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Radix overlays coordinate through module-level stacks in
// `@radix-ui/react-dismissable-layer` (Escape, outside clicks, body pointer-events) and
// `@radix-ui/react-focus-scope` (nested focus traps). Each installed copy has its own stack, so a Select
// inside a Dialog on two copies closes both on Escape and leaves `pointer-events: none` on the body.
// This test keeps the lockfile on exactly one copy of each. See docs/architecture/design-system.md.

const LOCKFILE = path.join(__dirname, "../../../pnpm-lock.yaml");
const SHARED_LAYER_PACKAGES = [
  "@radix-ui/react-dismissable-layer",
  "@radix-ui/react-focus-scope",
] as const;
const OVERLAYS = [
  "@radix-ui/react-dialog",
  "@radix-ui/react-dropdown-menu",
  "@radix-ui/react-select",
  "@radix-ui/react-tooltip",
  "@radix-ui/react-toast",
] as const;
// An overlay that wraps another package which owns the layer.
const VIA: Record<string, string> = {
  "@radix-ui/react-dropdown-menu": "@radix-ui/react-menu",
};

const lock = readFileSync(LOCKFILE, "utf8").split("\n");

/** Lines of a top-level section (`importers:`, `packages:`, `snapshots:`), without its header. */
function section(name: string): string[] {
  const start = lock.indexOf(`${name}:`);
  if (start === -1) return [];
  const out: string[] = [];
  for (const line of lock.slice(start + 1)) {
    if (line !== "" && !line.startsWith(" ")) break;
    out.push(line);
  }
  return out;
}

const unquote = (s: string) => s.replace(/^'|'$/g, "");

/** Splits `name@1.2.3(peers)` into the package name and the full version (with peer suffix). */
function splitKey(key: string): { name: string; version: string } {
  const at = key.indexOf("@", 1);
  return { name: key.slice(0, at), version: key.slice(at + 1) };
}

const bareVersion = (version: string) => version.split("(")[0] ?? version;

/** Every distinct resolved version of `name` under `packages:`. */
function installedVersions(name: string): string[] {
  const versions = new Set<string>();
  for (const line of section("packages")) {
    const m = /^ {2}(\S.*):$/.exec(line);
    if (!m?.[1]) continue;
    const key = splitKey(unquote(m[1]));
    if (key.name === name) versions.add(bareVersion(key.version));
  }
  return [...versions].sort();
}

/** Resolved versions (with peer suffix) of the `packages/ui` importer's dependencies. */
function uiImporterVersions(): Map<string, string> {
  const block = section("importers");
  const start = block.indexOf("  packages/ui:");
  const result = new Map<string, string>();
  if (start === -1) return result;
  let current: string | undefined;
  for (const line of block.slice(start + 1)) {
    if (/^ {2}\S/.test(line)) break;
    const dep = /^ {6}(\S.*):$/.exec(line);
    if (dep?.[1]) current = unquote(dep[1]);
    const ver = /^ {8}version: (.+)$/.exec(line);
    if (ver?.[1] && current) result.set(current, ver[1]);
  }
  return result;
}

/** Dependencies of one snapshot, keyed by package name, valued by resolved version (with peers). */
function snapshotDependencies(key: string): Map<string, string> {
  const block = section("snapshots");
  const start = block.findIndex(
    (l) => unquote(l.slice(2).replace(/:$/, "")) === key,
  );
  const deps = new Map<string, string>();
  if (start === -1) return deps;
  let inDependencies = false;
  for (const line of block.slice(start + 1)) {
    if (/^ {2}\S/.test(line)) break;
    if (/^ {4}\S/.test(line)) inDependencies = line.trim() === "dependencies:";
    const dep = /^ {6}(\S.*): (.+)$/.exec(line);
    if (inDependencies && dep?.[1] && dep[2]) deps.set(unquote(dep[1]), dep[2]);
  }
  return deps;
}

describe("Radix overlays share one layer stack (pnpm-lock.yaml)", () => {
  it("reads a lockfile in the v9 format this parser understands", () => {
    expect(lock[0]).toBe("lockfileVersion: '9.0'");
    expect(section("packages").length).toBeGreaterThan(0);
    expect(section("snapshots").length).toBeGreaterThan(0);
    expect(uiImporterVersions().size).toBeGreaterThan(0);
  });

  it.each(SHARED_LAYER_PACKAGES)(
    "installs exactly one version of %s",
    (name) => {
      expect(
        installedVersions(name),
        `${name} is installed in more than one version. Bump the Radix overlays in packages/ui together so they share one copy.`,
      ).toHaveLength(1);
    },
  );

  it("resolves every overlay in @idcr/ui to the single installed layer versions", () => {
    const importer = uiImporterVersions();
    const mismatches: string[] = [];
    for (const overlay of OVERLAYS) {
      const resolved = importer.get(overlay);
      expect(
        resolved,
        `${overlay} is not a dependency of packages/ui`,
      ).toBeDefined();
      const owner = VIA[overlay] ?? overlay;
      const ownerVersion =
        owner === overlay
          ? resolved
          : snapshotDependencies(`${overlay}@${resolved}`).get(owner);
      expect(ownerVersion, `${overlay} has no ${owner} snapshot`).toBeDefined();
      const deps = snapshotDependencies(`${owner}@${ownerVersion}`);
      for (const layer of SHARED_LAYER_PACKAGES) {
        const version = deps.get(layer);
        if (layer === "@radix-ui/react-focus-scope" && version === undefined)
          continue; // e.g. toast has none
        const [only] = installedVersions(layer);
        if (version === undefined || bareVersion(version) !== only) {
          mismatches.push(
            `${overlay} -> ${layer}@${version ? bareVersion(version) : "missing"} (expected ${only})`,
          );
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});
