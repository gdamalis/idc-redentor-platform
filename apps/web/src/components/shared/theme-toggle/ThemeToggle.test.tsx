import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

const mockSetTheme = vi.fn();
let mockResolvedTheme: "light" | "dark" = "light";

vi.mock("next-themes", () => ({
  useTheme: () => ({
    resolvedTheme: mockResolvedTheme,
    setTheme: mockSetTheme,
  }),
}));

import esAR from "@public/locales/es-AR.json";
import enUS from "@public/locales/en-US.json";
import { ThemeToggle } from "./ThemeToggle";

interface LocaleCase {
  readonly locale: "es-AR" | "en-US";
  readonly messages: Record<string, unknown>;
  readonly toggleDarkLabel: string;
  readonly toggleLightLabel: string;
}

const LOCALES: readonly LocaleCase[] = [
  {
    locale: "es-AR",
    messages: esAR as unknown as Record<string, unknown>,
    toggleDarkLabel: "Cambiar a modo oscuro",
    toggleLightLabel: "Cambiar a modo claro",
  },
  {
    locale: "en-US",
    messages: enUS as unknown as Record<string, unknown>,
    toggleDarkLabel: "Switch to dark mode",
    toggleLightLabel: "Switch to light mode",
  },
];

beforeEach(() => {
  mockSetTheme.mockClear();
  mockResolvedTheme = "light";
});

describe("ThemeToggle", () => {
  describe.each(LOCALES)("$locale", (localeCase) => {
    it("toggles from light to dark in desktop icon variant with pointer-aware hit targets", () => {
      mockResolvedTheme = "light";

      render(
        <NextIntlClientProvider
          locale={localeCase.locale}
          messages={localeCase.messages}
          timeZone="UTC"
        >
          <ThemeToggle isSolid />
        </NextIntlClientProvider>,
      );

      const button = screen.getByRole("button", {
        name: localeCase.toggleDarkLabel,
      });
      expect(button.className).toContain("max-md:min-h-11");
      expect(button.className).toContain("pointer-coarse:min-h-11");

      fireEvent.click(button);
      expect(mockSetTheme).toHaveBeenCalledWith("dark");
    });

    it("toggles from dark to light with localized aria-label", () => {
      mockResolvedTheme = "dark";

      render(
        <NextIntlClientProvider
          locale={localeCase.locale}
          messages={localeCase.messages}
          timeZone="UTC"
        >
          <ThemeToggle isSolid={false} />
        </NextIntlClientProvider>,
      );

      const button = screen.getByRole("button", {
        name: localeCase.toggleLightLabel,
      });
      fireEvent.click(button);
      expect(mockSetTheme).toHaveBeenCalledWith("light");
    });

    it("renders visible localized label and >=44px mobile hit target in menu variant", () => {
      mockResolvedTheme = "light";

      render(
        <NextIntlClientProvider
          locale={localeCase.locale}
          messages={localeCase.messages}
          timeZone="UTC"
        >
          <ThemeToggle variant="menu" />
        </NextIntlClientProvider>,
      );

      const button = screen.getByRole("button", {
        name: localeCase.toggleDarkLabel,
      });
      expect(button).toHaveTextContent(localeCase.toggleDarkLabel);
      expect(button.className).toContain("max-md:min-h-11");
      expect(button.className).toContain("pointer-coarse:min-h-11");

      fireEvent.click(button);
      expect(mockSetTheme).toHaveBeenCalledWith("dark");
    });
  });
});
