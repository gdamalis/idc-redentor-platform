import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act, useState, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot, type Root } from "react-dom/client";

// The real next-intl provider + real locale JSON, so both locales are exercised and the
// BlogPostActions keys must exist (mirrors app/[locale]/error.test.tsx).
vi.mock("next-intl", async () => {
  const actual = await vi.importActual<typeof import("next-intl")>("next-intl");
  return actual;
});

vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} />
  ),
}));

vi.mock("@src/lib/analytics", () => ({ trackEvent: vi.fn() }));
vi.mock("@idcr/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@idcr/ui")>()),
  toast: vi.fn(),
}));

import { NextIntlClientProvider } from "next-intl";
import esAR from "@public/locales/es-AR.json";
import enUS from "@public/locales/en-US.json";
import { trackEvent } from "@src/lib/analytics";
import { toast } from "@idcr/ui";
import { buildShareUrl, ShareButton } from "./ShareButton";

// buildShareUrl is a pure helper exported from ShareButton — no React, no mocks needed
describe("buildShareUrl", () => {
  it('produces /predicas/<slug> path when basePath is "predicas"', () => {
    const url = buildShareUrl({
      baseUrl: "https://www.idcredentor.org",
      locale: "es-AR",
      basePath: "predicas",
      slug: "gracia-suficiente",
    });
    expect(url).toBe(
      "https://www.idcredentor.org/es-AR/predicas/gracia-suficiente",
    );
  });

  it('produces /blog/<slug> path when basePath is "blog"', () => {
    const url = buildShareUrl({
      baseUrl: "https://www.idcredentor.org",
      locale: "es-AR",
      basePath: "blog",
      slug: "mi-primer-post",
    });
    expect(url).toBe("https://www.idcredentor.org/es-AR/blog/mi-primer-post");
  });

  it("works with the en-US locale", () => {
    const url = buildShareUrl({
      baseUrl: "https://www.idcredentor.org",
      locale: "en-US",
      basePath: "blog",
      slug: "my-first-post",
    });
    expect(url).toBe("https://www.idcredentor.org/en-US/blog/my-first-post");
  });
});

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const LOCALES = [
  { locale: "es-AR", messages: esAR },
  { locale: "en-US", messages: enUS },
] as const;

type LocaleCase = (typeof LOCALES)[number];

const PROPS = {
  slug: "gracia-suficiente",
  basePath: "predicas",
  likeKey: "predica-gracia-suficiente",
  title: "Gracia suficiente",
  featuredImageUrl: "https://images.example.com/gracia.jpg",
} as const;

function shareButton({ locale, messages }: LocaleCase): ReactElement {
  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <ShareButton {...PROPS} />
    </NextIntlClientProvider>
  );
}

function expectedShareUrl(locale: string): string {
  return `${globalThis.location.origin}/${locale}/${PROPS.basePath}/${PROPS.slug}`;
}

function defineNavigatorShare(impl: (data: ShareData) => Promise<void>) {
  const share = vi.fn(impl);
  Object.defineProperty(navigator, "share", {
    value: share,
    configurable: true,
    writable: true,
  });
  return share;
}

function removeNavigatorShare() {
  // jsdom has no navigator.share; only remove the own property a test defined.
  if (Object.prototype.hasOwnProperty.call(navigator, "share")) {
    delete (navigator as { share?: unknown }).share;
  }
}

// ---------------------------------------------------------------------------
// Hydration harness: server-render to a string, then hydrate that markup on the client
// and collect every mismatch React reports (onRecoverableError + hydration console.error).
// ---------------------------------------------------------------------------

const HYDRATION_TEXT =
  /hydrat|did not match|didn't match|server rendered|#418|#423|#425/i;

interface HydrationResult {
  container: HTMLDivElement;
  root: Root;
  serverHtml: string;
  recoverableErrors: unknown[];
  hydrationConsoleErrors: string[];
}

const mountedRoots: Array<{ root: Root; container: HTMLElement }> = [];

async function serverRenderThenHydrate(
  serverUi: ReactElement,
  clientUi: ReactElement = serverUi,
): Promise<HydrationResult> {
  const serverHtml = renderToString(serverUi);
  const container = document.createElement("div");
  container.innerHTML = serverHtml;
  document.body.appendChild(container);

  const recoverableErrors: unknown[] = [];
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  let root!: Root;
  let calls: string[];
  try {
    await act(async () => {
      root = hydrateRoot(container, clientUi, {
        onRecoverableError: (error) => {
          recoverableErrors.push(error);
        },
      });
    });
  } finally {
    // Read the calls before restoring — mockRestore clears them.
    calls = consoleError.mock.calls.map((args) => args.map(String).join(" "));
    consoleError.mockRestore();
    mountedRoots.push({ root, container });
  }
  return {
    container,
    root,
    serverHtml,
    recoverableErrors,
    hydrationConsoleErrors: calls.filter((text) => HYDRATION_TEXT.test(text)),
  };
}

function errorText(errors: unknown[]): string {
  return errors
    .map((e) => (e instanceof Error ? e.message : String(e)))
    .join("\n");
}

beforeEach(() => {
  vi.mocked(trackEvent).mockClear();
  vi.mocked(toast).mockClear();
});

afterEach(() => {
  for (const { root, container } of mountedRoots.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
  cleanup();
  removeNavigatorShare();
  vi.restoreAllMocks();
});

describe("ShareButton hydration", () => {
  it("H0 harness control: reports a mismatch when server and client render differently", async () => {
    function Phase({ phase }: { readonly phase: string }) {
      const [value] = useState(phase);
      return <p>{value}</p>;
    }

    const result = await serverRenderThenHydrate(
      <Phase phase="server" />,
      <Phase phase="client" />,
    );

    expect(
      result.recoverableErrors.length + result.hydrationConsoleErrors.length,
    ).toBeGreaterThan(0);
    expect(
      errorText(result.recoverableErrors) +
        result.hydrationConsoleErrors.join("\n"),
    ).toMatch(HYDRATION_TEXT);
  });

  describe.each(LOCALES)("$locale", (localeCase) => {
    it("H1 hydrates without a mismatch when navigator.share is absent (desktop)", async () => {
      removeNavigatorShare();

      const result = await serverRenderThenHydrate(shareButton(localeCase));

      expect(errorText(result.recoverableErrors)).toBe("");
      expect(result.hydrationConsoleErrors).toEqual([]);
      expect(
        screen.getByRole("button", {
          name: localeCase.messages.BlogPostActions.share,
        }),
      ).toBeInTheDocument();
    });

    it("H2 hydrates without a mismatch when navigator.share is present, then shares natively", async () => {
      // Reference markup rendered with no navigator.share at all (a real server).
      removeNavigatorShare();
      const serverHtmlWithoutShare = renderToString(shareButton(localeCase));

      // navigator.share exists for both the string render and the hydration (a mobile browser).
      const share = defineNavigatorShare(async () => {});
      const result = await serverRenderThenHydrate(shareButton(localeCase));

      expect(errorText(result.recoverableErrors)).toBe("");
      expect(result.hydrationConsoleErrors).toEqual([]);
      // SSR markup does not depend on navigator.share (server snapshot is always false).
      expect(result.serverHtml).toBe(serverHtmlWithoutShare);

      // After hydration settles the component has switched to native mode.
      await act(async () => {
        fireEvent.click(
          screen.getByRole("button", {
            name: localeCase.messages.BlogPostActions.share,
          }),
        );
      });

      expect(share).toHaveBeenCalledTimes(1);
      expect(share).toHaveBeenCalledWith({
        title: PROPS.title,
        url: expectedShareUrl(localeCase.locale),
      });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});

describe("ShareButton behaviour", () => {
  describe.each(LOCALES)("$locale", (localeCase) => {
    const t = localeCase.messages.BlogPostActions;

    it("B1 native: shares the URL via navigator.share and tracks method native, no dialog", async () => {
      const share = defineNavigatorShare(async () => {});
      render(shareButton(localeCase));

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: t.share }));
      });

      expect(share).toHaveBeenCalledTimes(1);
      expect(share).toHaveBeenCalledWith({
        title: PROPS.title,
        url: expectedShareUrl(localeCase.locale),
      });
      expect(trackEvent).toHaveBeenCalledWith("blog_post_share", {
        slug: PROPS.likeKey,
        method: "native",
      });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("B2 native cancel: an AbortError is neither logged nor tracked", async () => {
      const share = defineNavigatorShare(async () => {
        throw new DOMException("Share canceled", "AbortError");
      });
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      render(shareButton(localeCase));

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: t.share }));
      });

      expect(share).toHaveBeenCalledTimes(1);
      expect(consoleError).not.toHaveBeenCalled();
      expect(trackEvent).not.toHaveBeenCalled();
    });

    it("B3 desktop: opens a dialog with the five share options and closes it", async () => {
      removeNavigatorShare();
      render(shareButton(localeCase));

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: t.share }));
      });

      const dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveTextContent(t.share);
      for (const label of [
        t["copy-link"],
        "Facebook",
        "WhatsApp",
        "X",
        t.email,
      ]) {
        expect(
          screen.getByRole("button", { name: new RegExp(`^${label}$`) }),
        ).toBeInTheDocument();
      }

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: t.close }));
      });
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
    });

    it("B4 desktop copy link: writes the URL to the clipboard, toasts, tracks and closes", async () => {
      removeNavigatorShare();
      const writeText = vi.fn(async () => {});
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
      });
      render(shareButton(localeCase));

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: t.share }));
      });
      await screen.findByRole("dialog");

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: t["copy-link"] }));
      });

      expect(writeText).toHaveBeenCalledWith(
        expectedShareUrl(localeCase.locale),
      );
      expect(toast).toHaveBeenCalledWith({ title: t["link-copied"] });
      expect(trackEvent).toHaveBeenCalledWith("blog_post_share", {
        slug: PROPS.likeKey,
        method: "copy_link",
      });
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
    });
  });
});

describe("ShareButton focus return", () => {
  it("returns focus to the share button when the dialog is closed with Escape", async () => {
    const user = userEvent.setup();
    render(shareButton(LOCALES[1]));
    const button = screen.getByRole("button", { name: "Share" });
    await user.click(button);
    expect(await screen.findByRole("dialog")).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(button);
  });
});
