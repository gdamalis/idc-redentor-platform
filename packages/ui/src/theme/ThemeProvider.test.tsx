import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const providerProps = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("next-themes", () => ({
  ThemeProvider: (props: { children: React.ReactNode }) => {
    providerProps.current = props;
    return <div data-testid="next-themes">{props.children}</div>;
  },
}));

import { ThemeProvider } from "./ThemeProvider";

describe("ThemeProvider", () => {
  it("fixes the class strategy, system default and no transition flash", () => {
    render(
      <ThemeProvider>
        <span>child</span>
      </ThemeProvider>,
    );

    expect(providerProps.current).toMatchObject({
      attribute: "class",
      defaultTheme: "system",
      enableSystem: true,
      disableTransitionOnChange: true,
    });
    expect(screen.getByTestId("next-themes")).toHaveTextContent("child");
  });
});
