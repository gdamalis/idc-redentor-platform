import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

vi.mock("@vercel/analytics/react", () => ({
  Analytics: () => <div data-testid="va-analytics" />,
}));
vi.mock("@vercel/speed-insights/next", () => ({
  SpeedInsights: () => <div data-testid="va-speed" />,
}));

import { ConsentGatedVercelInsights } from "./ConsentGatedVercelInsights";
import { setConsentPreference } from "@src/lib/consent";

describe("ConsentGatedVercelInsights", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders nothing with no stored choice", () => {
    render(<ConsentGatedVercelInsights />);
    expect(screen.queryByTestId("va-analytics")).toBeNull();
    expect(screen.queryByTestId("va-speed")).toBeNull();
  });

  it("renders nothing when denied", () => {
    localStorage.setItem("analytics-consent", "denied");
    render(<ConsentGatedVercelInsights />);
    expect(screen.queryByTestId("va-analytics")).toBeNull();
    expect(screen.queryByTestId("va-speed")).toBeNull();
  });

  it("renders both tools when granted", () => {
    localStorage.setItem("analytics-consent", "granted");
    render(<ConsentGatedVercelInsights />);
    expect(screen.getByTestId("va-analytics")).toBeTruthy();
    expect(screen.getByTestId("va-speed")).toBeTruthy();
  });

  it("mounts both tools when consent is granted during the page view", () => {
    render(<ConsentGatedVercelInsights />);
    expect(screen.queryByTestId("va-analytics")).toBeNull();

    act(() => setConsentPreference("granted"));

    expect(screen.getByTestId("va-analytics")).toBeTruthy();
    expect(screen.getByTestId("va-speed")).toBeTruthy();
  });

  it("server render stays closed even with granted stored", () => {
    localStorage.setItem("analytics-consent", "granted");
    const html = renderToString(<ConsentGatedVercelInsights />);
    expect(html).not.toContain("va-analytics");
    expect(html).not.toContain("va-speed");
  });

  it("the locale layout uses the gate and no longer imports the Vercel packages", () => {
    const source = readFileSync(
      resolve(__dirname, "../../../app/[locale]/layout.tsx"),
      "utf8",
    );
    expect(source).not.toContain("@vercel/analytics");
    expect(source).not.toContain("@vercel/speed-insights");
    expect(source).toContain("<ConsentGatedVercelInsights");
  });
});
