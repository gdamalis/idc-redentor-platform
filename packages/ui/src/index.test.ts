import { describe, expect, it } from "vitest";
import * as ui from "./index";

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
