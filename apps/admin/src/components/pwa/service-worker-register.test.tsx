import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { ServiceWorkerRegister } from "./service-worker-register";

describe("ServiceWorkerRegister", () => {
  const originalEnv = process.env.NODE_ENV;
  const originalServiceWorker = Object.getOwnPropertyDescriptor(
    navigator,
    "serviceWorker",
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.stubEnv("NODE_ENV", originalEnv ?? "test");
    if (originalServiceWorker) {
      Object.defineProperty(navigator, "serviceWorker", originalServiceWorker);
    } else {
      Reflect.deleteProperty(navigator, "serviceWorker");
    }
  });

  it("registers /sw.js with root scope and updateViaCache none outside development", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const registerMock = vi.fn().mockResolvedValue({});
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { register: registerMock },
    });

    const { container } = render(<ServiceWorkerRegister />);
    expect(container).toBeEmptyDOMElement();

    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledWith("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
    });
  });

  it("skips registration when NODE_ENV is development", () => {
    vi.stubEnv("NODE_ENV", "development");
    const registerMock = vi.fn().mockResolvedValue({});
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { register: registerMock },
    });

    render(<ServiceWorkerRegister />);

    expect(registerMock).not.toHaveBeenCalled();
  });

  it("no-ops cleanly when the browser does not support service workers", () => {
    vi.stubEnv("NODE_ENV", "production");
    Reflect.deleteProperty(navigator, "serviceWorker");

    expect(() => render(<ServiceWorkerRegister />)).not.toThrow();
  });

  it("logs and swallows registration rejections without throwing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const error = new Error("SW registration blocked");
    const registerMock = vi.fn().mockRejectedValue(error);
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { register: registerMock },
    });
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    render(<ServiceWorkerRegister />);

    await waitFor(() => {
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "[pwa] Service worker registration failed",
        error,
      );
    });

    consoleErrorSpy.mockRestore();
  });
});
