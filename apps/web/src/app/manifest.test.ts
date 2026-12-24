import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_COLORS } from "@idcr/ui";
import manifest from "./manifest";

interface PngDimensions {
  width: number;
  height: number;
}

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function readPngDimensions(filePath: string): PngDimensions {
  const bytes = readFileSync(filePath);
  expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  expect(bytes.subarray(12, 16).toString("ascii")).toBe("IHDR");
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

const PUBLIC_DIR = path.resolve(__dirname, "../../public");

describe("PWA manifest", () => {
  it("declares the required fields for installability", () => {
    const result = manifest();

    expect(result.name).toBe("Iglesia de Cristo Redentor");
    expect(result.short_name).toBe("IDC Redentor");
    expect(result.description).toBe(
      "Iglesia de Cristo Redentor - Comunidad cristiana reformada en Buenos Aires.",
    );
    expect(result.start_url).toBe("/");
    expect(result.display).toBe("standalone");
  });

  it("declares separate any and maskable entries for both 192x192 and 512x512 icons", () => {
    const icons = manifest().icons ?? [];

    expect(icons).toEqual([
      {
        src: "/assets/img/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/assets/img/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/assets/img/icon-192-maskable.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/assets/img/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ]);
  });

  it("points every icon at a real PNG on disk with IHDR dimensions matching its declared sizes", () => {
    for (const icon of manifest().icons ?? []) {
      expect(icon.src.startsWith("/assets/img/")).toBe(true);
      expect(icon.type).toBe("image/png");

      const filePath = path.join(PUBLIC_DIR, icon.src);
      expect(existsSync(filePath)).toBe(true);

      const [expectedWidth, expectedHeight] = String(icon.sizes)
        .split("x")
        .map(Number);
      const { width, height } = readPngDimensions(filePath);
      expect(width).toBe(expectedWidth);
      expect(height).toBe(expectedHeight);
    }
  });

  it("uses the light-theme brand tokens for its chrome colors", () => {
    const result = manifest();

    expect(result.theme_color).toBe(BRAND_COLORS.primary);
    expect(result.background_color).toBe(BRAND_COLORS.background);
  });
});
