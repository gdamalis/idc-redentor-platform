import { describe, expect, it } from "vitest";
import * as ui from "./index";
import { ELEVATIONS, MOTION_DURATIONS, Z_LAYERS } from "./index";

// ICR-247: the six web primitives promoted into @idcr/ui are public API of the
// RSC-safe root barrel.
const PROMOTED = [
  "Typography",
  "Divider",
  "Container",
  "SectionHeader",
  "Spinner",
  "Toast",
  "ToastProvider",
  "ToastViewport",
  "ToastTitle",
  "ToastDescription",
  "ToastClose",
  "ToastAction",
  "Toaster",
  "useToast",
  "toast",
] as const;

describe("@idcr/ui root barrel (ICR-247)", () => {
  it.each(PROMOTED)("exports %s", (name) => {
    expect((ui as Record<string, unknown>)[name]).toBeDefined();
  });
});

describe("@idcr/ui root barrel (ICR-249)", () => {
  it("exports the elevation, layer and motion mirrors", () => {
    expect(ELEVATIONS).toEqual(["card", "raised", "overlay"]);
    expect(Z_LAYERS.toast).toBe(100);
    expect(MOTION_DURATIONS.fast).toBe(0.15);
  });
});

describe("@idcr/ui root barrel (ICR-250)", () => {
  it.each([
    "PageHeader",
    "EmptyState",
    "Skeleton",
    "Tooltip",
    "TOOLTIP_CONTENT_CLASSES",
  ] as const)("exports %s", (name) => {
    expect((ui as Record<string, unknown>)[name]).toBeDefined();
  });
});
