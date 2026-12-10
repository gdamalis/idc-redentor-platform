import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Textarea } from "../../index";

describe("Textarea", () => {
  it("renders min-h-24, mobile-safe text sizing, and contained inset focus ring", () => {
    render(<Textarea aria-label="mensaje" />);
    const textarea = screen.getByRole("textbox");

    expect(textarea.className).toContain("min-h-24");
    expect(textarea.className).toContain("border border-input");
    expect(textarea.className).toContain("text-base");
    expect(textarea.className).toContain("md:text-sm");
    expect(textarea.className).toContain("focus-visible:inset-ring-1");
    expect(textarea.className).toContain("focus-visible:inset-ring-ring");
    expect(textarea.className).toContain("focus-visible:border-ring");
    expect(textarea.className).toContain("focus-visible:outline-none");
  });

  it("merges caller className and forwards ref", () => {
    const ref = createRef<HTMLTextAreaElement>();
    render(<Textarea aria-label="mensaje" className="min-h-36" ref={ref} />);
    const textarea = screen.getByRole("textbox");

    expect(ref.current).toBeInstanceOf(HTMLTextAreaElement);
    expect(textarea.className).toContain("min-h-36");
    expect(textarea.className).toContain("rounded-md");
  });
});
