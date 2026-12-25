import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

// ── jsdom stubs ───────────────────────────────────────────────────────────────
// jsdom does not implement matchMedia or HTMLMediaElement playback; stub both.
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// ── jsdom stubs for HTMLMediaElement ──────────────────────────────────────────
// jsdom does not implement HTMLMediaElement playback; stub out what we need.
Object.defineProperty(HTMLMediaElement.prototype, "play", {
  configurable: true,
  value: vi.fn().mockResolvedValue(undefined),
});
Object.defineProperty(HTMLMediaElement.prototype, "pause", {
  configurable: true,
  value: vi.fn(),
});
Object.defineProperty(HTMLMediaElement.prototype, "duration", {
  configurable: true,
  get: () => 0,
});
const setCurrentTimeSpy = vi.fn();

Object.defineProperty(HTMLMediaElement.prototype, "currentTime", {
  configurable: true,
  get: () => 0,
  set: setCurrentTimeSpy,
});
Object.defineProperty(HTMLMediaElement.prototype, "playbackRate", {
  configurable: true,
  get: () => 1,
  set: vi.fn(),
});

// ── next-intl mock ────────────────────────────────────────────────────────────
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

// ── motion module mock ────────────────────────────────────────────────────────
// Renders children directly; avoids animation-related DOM quirks in jsdom.
// Framer-motion mock: strip motion-only props (whileTap, initial, animate, exit,
// transition, whileInView, viewport) before forwarding to real DOM elements.
// We collect them all into `rest` via a type cast and forward only DOM-safe props.

function stripMotionProps<T extends Record<string, unknown>>(
  props: T,
): Record<string, unknown> {
  const {
    whileTap: _a,
    initial: _b,
    animate: _c,
    exit: _d,
    transition: _e,
    whileInView: _f,
    viewport: _g,
    ...domProps
  } = props;
  void _a;
  void _b;
  void _c;
  void _d;
  void _e;
  void _f;
  void _g;
  return domProps;
}

vi.mock("@src/components/ui/motion", () => ({
  MotionScope: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  m: {
    button: ({
      children,
      ...rest
    }: { children?: React.ReactNode } & Record<string, unknown>) => (
      <button
        {...(stripMotionProps(
          rest,
        ) as React.ButtonHTMLAttributes<HTMLButtonElement>)}
      >
        {children}
      </button>
    ),
    span: ({
      children,
      ...rest
    }: { children?: React.ReactNode } & Record<string, unknown>) => (
      <span
        {...(stripMotionProps(rest) as React.HTMLAttributes<HTMLSpanElement>)}
      >
        {children}
      </span>
    ),
    div: ({
      children,
      ...rest
    }: { children?: React.ReactNode } & Record<string, unknown>) => (
      <div
        {...(stripMotionProps(rest) as React.HTMLAttributes<HTMLDivElement>)}
      >
        {children}
      </div>
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
  useReducedMotion: () => false,
}));

import React from "react";
import { SermonAudioPlayer, formatTime } from "./SermonAudioPlayer";

// ─────────────────────────────────────────────────────────────────────────────
// formatTime helper
// ─────────────────────────────────────────────────────────────────────────────

describe("formatTime", () => {
  it("formats 0 seconds as 0:00", () => {
    expect(formatTime(0)).toBe("0:00");
  });

  it("formats 65 seconds as 1:05", () => {
    expect(formatTime(65)).toBe("1:05");
  });

  it("formats 3600 seconds as 60:00", () => {
    expect(formatTime(3600)).toBe("60:00");
  });

  it("formats 90 seconds as 1:30", () => {
    expect(formatTime(90)).toBe("1:30");
  });

  it("pads single-digit seconds with leading zero", () => {
    expect(formatTime(61)).toBe("1:01");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SermonAudioPlayer component
// ─────────────────────────────────────────────────────────────────────────────

const defaultProps = {
  src: "https://example.com/sermon.mp3",
  title: "Gracia suficiente",
};

describe("SermonAudioPlayer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders a hidden <audio> element without the native controls attribute", () => {
    const { container } = render(<SermonAudioPlayer {...defaultProps} />);
    const audio = container.querySelector("audio");
    expect(audio).not.toBeNull();
    expect(audio).not.toHaveAttribute("controls");
    expect(audio).toHaveClass("hidden");
  });

  it("renders a play button with a localized aria-label", () => {
    render(<SermonAudioPlayer {...defaultProps} />);
    // useTranslations returns the key itself in mock
    const playBtn = screen.getByRole("button", { name: /play/i });
    expect(playBtn).toBeDefined();
  });

  it("renders a time scrubber input of type range", () => {
    const { container } = render(<SermonAudioPlayer {...defaultProps} />);
    const scrubber = container.querySelector('input[type="range"]');
    expect(scrubber).not.toBeNull();
    expect(scrubber).toHaveAttribute("min", "0");
  });

  it("renders a time readout in mm:ss / mm:ss format", () => {
    render(<SermonAudioPlayer {...defaultProps} />);
    // With 0 duration the readout should be 0:00 / 0:00
    expect(screen.getByText(/0:00\s*\/\s*0:00/)).toBeDefined();
  });

  it("renders a speed button", () => {
    render(<SermonAudioPlayer {...defaultProps} />);
    // speed button shows current playback rate as text, e.g. "1x"
    expect(screen.getByText("1x")).toBeDefined();
  });

  it("seeds the total duration from durationSeconds prop", () => {
    render(<SermonAudioPlayer {...defaultProps} durationSeconds={90} />);
    // total time should show 1:30 initially
    expect(screen.getByText(/0:00\s*\/\s*1:30/)).toBeDefined();
  });

  it("uses localized aria-labels from Sermons namespace", () => {
    render(<SermonAudioPlayer {...defaultProps} />);
    // The mock returns the key string; play button label = "play"
    expect(screen.getByRole("button", { name: "play" })).toBeDefined();
  });

  it("renders the speed button with accessible label", () => {
    render(<SermonAudioPlayer {...defaultProps} />);
    expect(screen.getByRole("button", { name: "speed" })).toBeDefined();
  });

  it("uses higher-contrast light-mode foreground tokens over bg-muted/30 for time readout and speed button", () => {
    render(<SermonAudioPlayer {...defaultProps} durationSeconds={90} />);

    const timeReadout = screen.getByText(/0:00\s*\/\s*1:30/);
    const timeClasses = timeReadout.className.split(/\s+/);
    expect(timeClasses).toContain("text-foreground/80");
    expect(timeClasses).toContain("dark:text-muted-foreground");
    expect(timeClasses).not.toContain("text-muted-foreground");

    const speedButton = screen.getByRole("button", { name: "speed" });
    const speedClasses = speedButton.className.split(/\s+/);
    expect(speedClasses).toContain("text-foreground/80");
    expect(speedClasses).toContain("dark:text-muted-foreground");
    expect(speedClasses).not.toContain("text-muted-foreground");
  });

  it("renders a pointer-aware 44px seek hit box with zero negative-inset halos", () => {
    const { container } = render(
      <SermonAudioPlayer {...defaultProps} durationSeconds={90} />,
    );

    const scrubber = container.querySelector<HTMLInputElement>(
      'input[type="range"]',
    );
    expect(scrubber).not.toBeNull();

    const inputClasses = scrubber!.className.split(/\s+/);
    expect(inputClasses).toContain("h-9");
    expect(inputClasses).toContain("max-md:min-h-11");
    expect(inputClasses).toContain("pointer-coarse:min-h-11");
    expect(inputClasses).toContain("bg-transparent");
    expect(inputClasses).toContain("touch-pan-y");
    expect(inputClasses).toContain("focus-visible:ring-2");
    expect(inputClasses).toContain("focus-visible:ring-ring");
    expect(inputClasses).not.toContain("h-1.5");
    expect(inputClasses).not.toContain("bg-border");
    expect(scrubber!.className).not.toMatch(/before:-/);

    const wrapper = scrubber!.parentElement;
    expect(wrapper).not.toBeNull();
    const wrapperClasses = wrapper!.className.split(/\s+/);
    expect(wrapperClasses).toContain("relative");
    expect(wrapperClasses).toContain("min-w-0");
    expect(wrapperClasses).toContain("flex-1");
    expect(wrapper!.className).not.toMatch(/before:-/);
  });

  it("exposes formatted aria-valuetext for known duration and clamps non-finite or omitted duration to 0%", () => {
    const { container, unmount } = render(
      <SermonAudioPlayer {...defaultProps} durationSeconds={90} />,
    );

    const scrubber = container.querySelector<HTMLInputElement>(
      'input[type="range"]',
    );
    const fill = container.querySelector<HTMLElement>(
      '[data-slot="seek-fill"]',
    );
    expect(scrubber).toHaveAttribute("aria-valuetext", "0:00 / 1:30");
    expect(fill).not.toBeNull();
    expect(fill!.style.width).toBe("0%");
    unmount();

    const nanRender = render(
      <SermonAudioPlayer {...defaultProps} durationSeconds={Number.NaN} />,
    );
    const nanScrubber = nanRender.container.querySelector<HTMLInputElement>(
      'input[type="range"]',
    );
    const nanFill = nanRender.container.querySelector<HTMLElement>(
      '[data-slot="seek-fill"]',
    );
    expect(nanScrubber).toHaveAttribute("max", "0");
    expect(nanScrubber).toHaveAttribute("aria-valuetext", "0:00 / 0:00");
    expect(nanFill).not.toBeNull();
    expect(nanFill!.style.width).toBe("0%");
  });

  it("initializes aria-valuetext to 0:00 / 0:00 and seek-fill to 0% when durationSeconds is omitted on mount", () => {
    const { container } = render(<SermonAudioPlayer {...defaultProps} />);

    const scrubber = container.querySelector<HTMLInputElement>(
      'input[type="range"]',
    );
    const fill = container.querySelector<HTMLElement>(
      '[data-slot="seek-fill"]',
    );
    expect(scrubber).toHaveAttribute("max", "0");
    expect(scrubber).toHaveAttribute("aria-valuetext", "0:00 / 0:00");
    expect(fill).not.toBeNull();
    expect(fill!.style.width).toBe("0%");
  });

  it("updates audio.currentTime, aria-valuetext, time readout, and seek-fill width when seeking", () => {
    const { container } = render(
      <SermonAudioPlayer {...defaultProps} durationSeconds={90} />,
    );

    const scrubber = container.querySelector<HTMLInputElement>(
      'input[type="range"]',
    );
    const fill = container.querySelector<HTMLElement>(
      '[data-slot="seek-fill"]',
    );
    expect(scrubber).not.toBeNull();
    expect(fill).not.toBeNull();

    fireEvent.change(scrubber!, { target: { value: "45" } });

    expect(setCurrentTimeSpy).toHaveBeenCalledWith(45);
    expect(scrubber!.value).toBe("45");
    expect(scrubber).toHaveAttribute("aria-valuetext", "0:45 / 1:30");
    expect(screen.getByText(/0:45\s*\/\s*1:30/)).toBeDefined();
    expect(fill!.style.width).toBe("50%");
  });

  it("uses semantic track, fill, and thumb tokens meeting WCAG 1.4.11 >=3:1 contrast in light and dark modes", () => {
    const { container } = render(
      <SermonAudioPlayer {...defaultProps} durationSeconds={90} />,
    );

    const track = container.querySelector<HTMLElement>(
      '[data-slot="seek-track"]',
    );
    const fill = container.querySelector<HTMLElement>(
      '[data-slot="seek-fill"]',
    );
    const scrubber = container.querySelector<HTMLInputElement>(
      'input[type="range"]',
    );

    expect(track).not.toBeNull();
    expect(fill).not.toBeNull();
    expect(scrubber).not.toBeNull();

    expect(track).toHaveAttribute("aria-hidden", "true");
    const trackClasses = track!.className.split(/\s+/);
    expect(trackClasses).toContain("pointer-events-none");
    expect(trackClasses).toContain("h-1.5");
    expect(trackClasses).toContain("bg-muted-foreground");
    expect(trackClasses).toContain("dark:bg-muted-foreground/70");
    expect(trackClasses).not.toContain("bg-border");

    const fillClasses = fill!.className.split(/\s+/);
    expect(fillClasses).toContain("bg-primary");

    const inputClasses = scrubber!.className.split(/\s+/);
    expect(inputClasses).toContain("[&::-webkit-slider-thumb]:bg-primary");
    expect(inputClasses).toContain(
      "[&::-webkit-slider-thumb]:border-background",
    );
    expect(inputClasses).toContain("[&::-moz-range-thumb]:bg-primary");
    expect(inputClasses).toContain("[&::-moz-range-thumb]:border-background");

    // Verify WCAG 2.x relative-luminance contrast directly from packages/ui/src/tokens.css
    // against the player surface (bg-muted/30 composited over bg-background).
    const tokensCssPath = path.resolve(
      __dirname,
      "../../../../../../packages/ui/src/tokens.css",
    );
    const tokensCss = readFileSync(tokensCssPath, "utf8");
    const lightTokens = parseCssBlockTokens(tokensCss, ":root");
    const darkTokens = parseCssBlockTokens(tokensCss, ".dark");

    const lightSurface = compositeRgb(
      parseHslToken(lightTokens["muted"]!),
      0.3,
      parseHslToken(lightTokens["background"]!),
    );
    const darkSurface = compositeRgb(
      parseHslToken(darkTokens["muted"]!),
      0.3,
      parseHslToken(darkTokens["background"]!),
    );

    const lightTrackRgb = parseHslToken(lightTokens["muted-foreground"]!);
    const darkTrackRgb = compositeRgb(
      parseHslToken(darkTokens["muted-foreground"]!),
      0.7,
      darkSurface,
    );
    const lightPrimaryRgb = parseHslToken(lightTokens["primary"]!);
    const darkPrimaryRgb = parseHslToken(darkTokens["primary"]!);

    expect(contrastRatio(lightTrackRgb, lightSurface)).toBeGreaterThanOrEqual(
      3,
    );
    expect(contrastRatio(darkTrackRgb, darkSurface)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(lightPrimaryRgb, lightSurface)).toBeGreaterThanOrEqual(
      3,
    );
    expect(contrastRatio(darkPrimaryRgb, darkSurface)).toBeGreaterThanOrEqual(
      3,
    );
  });
});

// ── WCAG 2.x contrast helpers for tokens.css verification ────────────────────

type Rgb = readonly [number, number, number];

function parseCssBlockTokens(
  css: string,
  selector: string,
): Record<string, string> {
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blockRe = /([^{}]+)\{([^{}]*)\}/g;
  let blockMatch: RegExpExecArray | null;
  let body: string | null = null;
  while ((blockMatch = blockRe.exec(flat))) {
    const rawSelector = (blockMatch[1] ?? "").split(";").pop()?.trim() ?? "";
    if (rawSelector === selector) {
      body = blockMatch[2] ?? "";
      break;
    }
  }
  if (!body) throw new Error(`tokens.css missing "${selector}" block`);

  const out: Record<string, string> = {};
  const declRe = /--([\w-]+)\s*:\s*([^;]+);/g;
  let declMatch: RegExpExecArray | null;
  while ((declMatch = declRe.exec(body))) {
    out[declMatch[1] ?? ""] = (declMatch[2] ?? "").trim();
  }
  return out;
}

function parseHslToken(value: string): Rgb {
  const match = value.trim().match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/);
  if (!match) throw new Error(`Not an HSL token: "${value}"`);
  const h = Number(match[1]);
  const s = Number(match[2]) / 100;
  const l = Number(match[3]) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

function compositeRgb(fg: Rgb, alpha: number, bg: Rgb): Rgb {
  return [
    fg[0] * alpha + bg[0] * (1 - alpha),
    fg[1] * alpha + bg[1] * (1 - alpha),
    fg[2] * alpha + bg[2] * (1 - alpha),
  ];
}

function relativeLuminance([r, g, b]: Rgb): number {
  const channel = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const lumA = relativeLuminance(a);
  const lumB = relativeLuminance(b);
  const [hi, lo] = lumA > lumB ? [lumA, lumB] : [lumB, lumA];
  return (hi + 0.05) / (lo + 0.05);
}
