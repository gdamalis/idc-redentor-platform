import { render, screen } from "@testing-library/react";
import { MotionConfigContext, motion } from "framer-motion";
import { useContext } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { m, MotionScope } from "./index";

describe("MotionScope", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders an m component with its initial style", () => {
    render(
      <MotionScope>
        <m.div initial={{ opacity: 0 }}>hello</m.div>
      </MotionScope>,
    );
    const el = screen.getByText("hello");
    expect(el).toBeTruthy();
    expect(el.style.opacity).toBe("0");
  });

  it("throws when a full motion component is rendered inside it (strict mode)", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      render(
        <MotionScope>
          <motion.div initial={{ opacity: 0 }}>oops</motion.div>
        </MotionScope>,
      ),
    ).toThrow();
  });

  it("asks Framer Motion to follow the device's reduced-motion setting", () => {
    function Probe() {
      const { reducedMotion } = useContext(MotionConfigContext);
      return <p data-testid="probe">{reducedMotion}</p>;
    }
    render(
      <MotionScope>
        <Probe />
      </MotionScope>,
    );
    expect(screen.getByTestId("probe")).toHaveTextContent("user");
  });
});
