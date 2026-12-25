import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { LOGO } from "@idcr/ui";

const mockSetTheme = vi.fn();
let mockResolvedTheme: "light" | "dark" = "light";

vi.mock("next-themes", () => ({
  useTheme: () => ({
    resolvedTheme: mockResolvedTheme,
    setTheme: mockSetTheme,
  }),
}));

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    className,
  }: {
    src: string;
    alt: string;
    className?: string;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} />
  ),
}));

vi.mock("@src/i18n/routing", () => ({
  Link: ({
    href,
    children,
    locale,
    scroll: _scroll,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    locale?: string;
    scroll?: boolean;
  } & Record<string, unknown>) => {
    void _scroll;
    return (
      <a href={locale ? `/${locale}${href}` : href} {...rest}>
        {children}
      </a>
    );
  },
  usePathname: () => "/community",
}));

vi.mock("@src/lib/analytics", () => ({ trackEvent: vi.fn() }));

import esAR from "@public/locales/es-AR.json";
import enUS from "@public/locales/en-US.json";
import { Navbar } from "./Navbar";

interface LocaleCase {
  readonly locale: "es-AR" | "en-US";
  readonly messages: Record<string, unknown>;
  readonly toggleDarkLabel: string;
  readonly toggleMenuLabel: string;
  readonly otherLocaleCode: string;
}

const LOCALES: readonly LocaleCase[] = [
  {
    locale: "es-AR",
    messages: esAR as unknown as Record<string, unknown>,
    toggleDarkLabel: "Cambiar a modo oscuro",
    toggleMenuLabel: "Abrir o cerrar menú",
    otherLocaleCode: "EN",
  },
  {
    locale: "en-US",
    messages: enUS as unknown as Record<string, unknown>,
    toggleDarkLabel: "Switch to dark mode",
    toggleMenuLabel: "Toggle menu",
    otherLocaleCode: "ES",
  },
];

const MENU_ITEMS = [
  {
    groupName: "Comunidad",
    groupLink: { slug: "community" },
    featuredPages: [],
  },
];

beforeEach(() => {
  mockSetTheme.mockClear();
  mockResolvedTheme = "light";
});

describe("Navbar", () => {
  describe.each(LOCALES)("$locale", (localeCase) => {
    it("renders desktop ThemeToggle, mobile-menu ThemeToggle, localized menu toggle with >=44px mobile target, and Radix LanguageSwitcher", async () => {
      const user = userEvent.setup();

      render(
        <NextIntlClientProvider
          locale={localeCase.locale}
          messages={localeCase.messages}
          timeZone="UTC"
        >
          <Navbar menuItems={MENU_ITEMS} variant="solid" />
        </NextIntlClientProvider>,
      );

      // Desktop ThemeToggle is present before opening mobile menu
      const desktopToggle = screen.getByRole("button", {
        name: localeCase.toggleDarkLabel,
      });
      expect(desktopToggle).toBeInTheDocument();

      // Mobile menu button uses localized label and pointer-aware >=44px target
      const menuButton = screen.getByRole("button", {
        name: localeCase.toggleMenuLabel,
      });
      expect(menuButton.className).toContain("max-md:min-h-11");
      expect(menuButton.className).toContain("max-md:min-w-11");
      expect(menuButton.className).toContain("pointer-coarse:min-h-11");
      expect(menuButton.className).toContain("pointer-coarse:min-w-11");

      // Opening mobile menu reveals a second ThemeToggle with visible localized label
      fireEvent.click(menuButton);
      const allToggles = screen.getAllByRole("button", {
        name: localeCase.toggleDarkLabel,
      });
      expect(allToggles.length).toBe(2);
      const mobileToggle = allToggles.find((btn) =>
        btn.textContent?.includes(localeCase.toggleDarkLabel),
      );
      expect(mobileToggle).toBeDefined();

      // LanguageSwitcher uses @idcr/ui Radix DropdownMenu
      const languageTriggers = screen.getAllByRole("button", {
        name: new RegExp(localeCase.locale.split("-")[0], "i"),
      });
      expect(languageTriggers[0]).toHaveAttribute("aria-haspopup", "menu");
      await user.click(languageTriggers[0]);
      const menuItem = screen.getByRole("menuitem", {
        name: localeCase.otherLocaleCode,
      });
      expect(menuItem).toBeInTheDocument();
    });
  });

  it("tints the desktop toggle white over the hero and foreground once solid", () => {
    const renderNavbar = (variant: "overlay" | "solid") =>
      render(
        <NextIntlClientProvider
          locale="es-AR"
          messages={esAR as unknown as Record<string, unknown>}
          timeZone="UTC"
        >
          <Navbar menuItems={MENU_ITEMS} variant={variant} />
        </NextIntlClientProvider>,
      );

    const overlay = renderNavbar("overlay");
    expect(
      screen.getByRole("button", { name: "Cambiar a modo oscuro" }).className,
    ).toContain("text-white/90");
    overlay.unmount();

    renderNavbar("solid");
    expect(
      screen.getByRole("button", { name: "Cambiar a modo oscuro" }).className,
    ).toContain("text-foreground/80");
  });

  it.each([
    ["es-AR", esAR, "Cambiar a modo claro"],
    ["en-US", enUS, "Switch to light mode"],
  ] as const)(
    "names both toggles after the light theme in %s while dark",
    (locale, messages, label) => {
      mockResolvedTheme = "dark";
      render(
        <NextIntlClientProvider
          locale={locale}
          messages={messages as unknown as Record<string, unknown>}
          timeZone="UTC"
        >
          <Navbar menuItems={MENU_ITEMS} variant="solid" />
        </NextIntlClientProvider>,
      );

      fireEvent.click(
        screen.getByRole("button", {
          name: locale === "es-AR" ? "Abrir o cerrar menú" : "Toggle menu",
        }),
      );
      expect(screen.getAllByRole("button", { name: label })).toHaveLength(2);
    },
  );

  it("renders only LOGO.light in unscrolled overlay mode", () => {
    render(
      <NextIntlClientProvider
        locale="es-AR"
        messages={esAR as unknown as Record<string, unknown>}
        timeZone="UTC"
      >
        <Navbar menuItems={MENU_ITEMS} variant="overlay" />
      </NextIntlClientProvider>,
    );

    const images = screen.getAllByRole("img");
    const srcs = images.map((img) => img.getAttribute("src"));
    expect(srcs).toContain(LOGO.light);
    expect(srcs).not.toContain(LOGO.default);
  });

  it("renders both LOGO.default (dark:hidden) and LOGO.light (hidden dark:block) in solid mode", () => {
    render(
      <NextIntlClientProvider
        locale="es-AR"
        messages={esAR as unknown as Record<string, unknown>}
        timeZone="UTC"
      >
        <Navbar menuItems={MENU_ITEMS} variant="solid" />
      </NextIntlClientProvider>,
    );

    const images = screen.getAllByRole("img");
    const lightLogo = images.find(
      (img) => img.getAttribute("src") === LOGO.light,
    );
    const defaultLogo = images.find(
      (img) => img.getAttribute("src") === LOGO.default,
    );

    expect(defaultLogo).toBeDefined();
    expect(defaultLogo?.className).toContain("dark:hidden");
    expect(lightLogo).toBeDefined();
    expect(lightLogo?.className).toContain("hidden");
    expect(lightLogo?.className).toContain("dark:block");
  });

  it("offsets below the preview banner via its published height, not a constant", () => {
    const { container, rerender } = render(
      <NextIntlClientProvider
        locale="en-US"
        messages={enUS as unknown as Record<string, unknown>}
        timeZone="UTC"
      >
        <Navbar menuItems={MENU_ITEMS} hasPreviewBanner />
      </NextIntlClientProvider>,
    );
    const nav = container.querySelector("nav") as HTMLElement;
    expect(nav.className).toContain("top-[var(--preview-banner-height");
    expect(nav.className).not.toContain("top-10");

    rerender(
      <NextIntlClientProvider
        locale="en-US"
        messages={enUS as unknown as Record<string, unknown>}
        timeZone="UTC"
      >
        <Navbar menuItems={MENU_ITEMS} />
      </NextIntlClientProvider>,
    );
    expect(nav.className).toContain("top-0");
  });

  it("uses a near-opaque bar in solid mode and a transparent one in overlay mode (AA over bright images)", () => {
    const renderNav = (variant: "overlay" | "solid") =>
      render(
        <NextIntlClientProvider
          locale="en-US"
          messages={enUS as unknown as Record<string, unknown>}
          timeZone="UTC"
        >
          <Navbar menuItems={MENU_ITEMS} variant={variant} />
        </NextIntlClientProvider>,
      ).container.querySelector("nav") as HTMLElement;

    const solid = renderNav("solid");
    expect(solid.className).toContain("bg-background/95");
    expect(solid.className).not.toContain("bg-background/85");

    const overlay = renderNav("overlay");
    expect(overlay.className).toContain("bg-transparent");
    expect(overlay.className).not.toContain("bg-background");
  });
});
