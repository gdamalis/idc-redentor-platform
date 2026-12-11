import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Input } from "../../index";

describe("Input", () => {
  it("renders contained inset focus ring and pointer-aware height", () => {
    render(<Input aria-label="email" />);
    const input = screen.getByRole("textbox");

    expect(input.className).toContain("border border-input");
    expect(input.className).toContain("shadow-card");
    expect(input.className).toContain("h-9");
    expect(input.className).toContain("max-md:min-h-11");
    expect(input.className).toContain("pointer-coarse:min-h-11");
    expect(input.className).toContain("text-base");
    expect(input.className).toContain("md:text-sm");
    expect(input.className).toContain("focus-visible:inset-ring-1");
    expect(input.className).toContain("focus-visible:inset-ring-ring");
    expect(input.className).toContain("focus-visible:border-ring");
    expect(input.className).toContain("focus-visible:outline-none");
    expect(input.className).not.toMatch(/focus-visible:ring-1\b/);
  });

  it("merges caller className without dropping base classes", () => {
    render(<Input aria-label="email" className="mt-4 h-12" />);
    const input = screen.getByRole("textbox");

    expect(input.className).toContain("mt-4");
    expect(input.className).toContain("h-12");
    expect(input.className).toContain("rounded-md");
    expect(input.className).toContain("max-md:min-h-11");
  });

  it("forwards ref to the underlying <input> element", () => {
    const ref = createRef<HTMLInputElement>();
    render(<Input aria-label="email" ref={ref} />);
    expect(ref.current).toBeInstanceOf(HTMLInputElement);
  });

  it("forwards standard HTML attributes", () => {
    render(
      <Input
        aria-label="password"
        type="password"
        disabled
        value="secret"
        onChange={() => {}}
      />,
    );
    const input = screen.getByLabelText("password") as HTMLInputElement;

    expect(input.type).toBe("password");
    expect(input.disabled).toBe(true);
    expect(input.value).toBe("secret");
  });
});
