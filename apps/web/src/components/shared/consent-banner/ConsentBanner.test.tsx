import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { ConsentBanner } from "./ConsentBanner";

describe("ConsentBanner", () => {
  const gtag = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    gtag.mockClear();
    window.gtag = gtag as unknown as typeof window.gtag;
  });

  it("renders with no choice; accept stores granted, hides the banner and updates gtag", () => {
    render(<ConsentBanner />);
    fireEvent.click(screen.getByText("accept"));

    expect(localStorage.getItem("analytics-consent")).toBe("granted");
    expect(screen.queryByText("accept")).toBeNull();
    expect(gtag).toHaveBeenCalledWith("consent", "update", {
      analytics_storage: "granted",
    });
    expect(gtag).toHaveBeenCalledTimes(1);
  });

  it("decline stores denied and updates gtag", () => {
    render(<ConsentBanner />);
    fireEvent.click(screen.getByText("decline"));

    expect(localStorage.getItem("analytics-consent")).toBe("denied");
    expect(screen.queryByText("decline")).toBeNull();
    expect(gtag).toHaveBeenCalledWith("consent", "update", {
      analytics_storage: "denied",
    });
    expect(gtag).toHaveBeenCalledTimes(1);
  });

  it("does not render with a stored choice and applies it to gtag on mount", () => {
    localStorage.setItem("analytics-consent", "denied");
    act(() => {
      render(<ConsentBanner />);
    });

    expect(screen.queryByText("accept")).toBeNull();
    expect(gtag).toHaveBeenCalledWith("consent", "update", {
      analytics_storage: "denied",
    });
  });
});
