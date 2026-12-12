import * as ui from "@idcr/ui";
import * as theme from "@idcr/ui/theme";
import { describe, expect, it } from "vitest";
import {
  CATALOG_SECTIONS as SECTIONS,
  NON_VISUAL_EXPORTS,
  type CatalogSection,
} from "./registry";

const CATALOG_SECTIONS: readonly CatalogSection[] = SECTIONS;

const runtimeExports = [...Object.keys(ui), ...Object.keys(theme)].sort();
const sectionExports = CATALOG_SECTIONS.flatMap((s) => [...s.exports]);
const nonVisual = Object.keys(NON_VISUAL_EXPORTS);

describe("design-system catalog registry", () => {
  it("covers every runtime export of @idcr/ui and @idcr/ui/theme, and nothing else", () => {
    const covered = [...sectionExports, ...nonVisual].sort();
    const missing = runtimeExports.filter((name) => !covered.includes(name));
    const stale = covered.filter((name) => !runtimeExports.includes(name));

    expect({ missing, stale }).toEqual({ missing: [], stale: [] });
  });

  it("has unique kebab-case section ids", () => {
    const ids = CATALOG_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
  });

  it("lists no export twice", () => {
    const all = [...sectionExports, ...nonVisual];
    const duplicates = all.filter((name, i) => all.indexOf(name) !== i);
    expect(duplicates).toEqual([]);
  });

  it("gives every section at least one export", () => {
    const empty = CATALOG_SECTIONS.filter((s) => s.exports.length === 0).map(
      (s) => s.id,
    );
    expect(empty).toEqual([]);
  });

  it("gives every non-visual export a reason", () => {
    for (const [name, reason] of Object.entries(NON_VISUAL_EXPORTS)) {
      expect(reason.trim(), name).not.toBe("");
    }
  });
});
