"use client";

import { useState, useEffect } from "react";
import { Link } from "@src/i18n/routing";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { Menu, X } from "lucide-react";
import { Button, cn, LOGO, Container } from "@idcr/ui";
import { ThemeToggle } from "@idcr/ui/theme";
import LanguageSwitcher from "@src/components/shared/language-switcher/LanguageSwitcher";
import { trackEvent } from "@src/lib/analytics";
import type { MenuItem } from "@src/types/MenuItem";

interface NavbarProps {
  readonly menuItems?: MenuItem[];
  /**
   * Variant determines the navbar appearance:
   * - "overlay": Transparent with white text (default) - for dark/image backgrounds
   * - "solid": Always uses scrolled appearance - for theme-aware page surfaces
   */
  readonly variant?: "overlay" | "solid";
  /** Offsets the fixed navbar below the sticky PreviewBanner while Draft Mode is active. */
  readonly hasPreviewBanner?: boolean;
}

export const Navbar = ({
  menuItems = [],
  variant = "overlay",
  hasPreviewBanner = false,
}: NavbarProps) => {
  const t = useTranslations();
  const tTheme = useTranslations("theme");
  const themeLabels = {
    toDark: tTheme("toggleDark"),
    toLight: tTheme("toggleLight"),
  };
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Use "solid" styles when variant is "solid" or when user has scrolled
  const useSolidAppearance = variant === "solid" || isScrolled;

  return (
    <nav
      className={cn(
        "fixed left-0 right-0 z-fixed transition-all duration-(--duration-normal)",
        hasPreviewBanner
          ? "top-[var(--preview-banner-height,2.5rem)]"
          : "top-0",
        useSolidAppearance
          ? "bg-background/95 backdrop-blur-md border-b border-border/60 shadow-card py-4"
          : "bg-transparent py-6",
      )}
    >
      <Container className="flex items-center justify-between">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-3 group">
          {useSolidAppearance ? (
            <>
              <Image
                src={LOGO.default}
                alt={t("common.homepage")}
                width={144}
                height={96}
                className="block h-12 w-auto transition-transform group-hover:scale-105 dark:hidden"
                priority
              />
              <Image
                src={LOGO.light}
                alt={t("common.homepage")}
                width={144}
                height={96}
                className="hidden h-12 w-auto transition-transform group-hover:scale-105 dark:block"
                priority
              />
            </>
          ) : (
            <Image
              src={LOGO.light}
              alt={t("common.homepage")}
              width={144}
              height={96}
              className="h-12 w-auto transition-transform group-hover:scale-105"
              priority
            />
          )}
          <div className="flex flex-col">
            <span
              className={cn(
                "font-serif font-bold text-lg leading-none",
                // ds-allow: media-overlay — unscrolled hero navbar sits over dark photography
                useSolidAppearance ? "text-foreground" : "text-white",
              )}
            >
              {t("navbar.church-name")}
            </span>
            <span
              className={cn(
                "font-sans text-sm font-medium tracking-widest uppercase",
                // ds-allow: media-overlay — unscrolled hero navbar sits over dark photography
                useSolidAppearance ? "text-primary" : "text-white/90",
              )}
            >
              {t("navbar.church-subtitle")}
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden md:flex items-center gap-6 lg:gap-8">
          {menuItems.map((item) => (
            <Link
              key={item.groupLink.slug}
              href={`/${item.groupLink.slug}`}
              className={cn(
                "text-sm font-medium transition-colors hover:text-primary relative after:content-[''] after:absolute after:left-0 after:-bottom-1 after:h-[2px] after:w-0 after:bg-primary after:transition-all hover:after:w-full",
                // ds-allow: media-overlay — unscrolled hero navbar links sit over dark photography
                useSolidAppearance ? "text-foreground/80" : "text-white/90",
              )}
            >
              {item.groupName}
            </Link>
          ))}

          <div className="flex items-center gap-1">
            <LanguageSwitcher isScrolled={useSolidAppearance} />
            <ThemeToggle
              variant="ghost"
              labels={themeLabels}
              className={
                useSolidAppearance
                  ? "text-foreground/80 hover:bg-accent hover:text-foreground"
                  : // ds-allow: media-overlay — unscrolled hero navbar toggle sits over dark photography
                    "text-white/90 hover:bg-white/15 hover:text-white"
              }
            />
          </div>

          <Link
            href="/come-meet-us"
            onClick={() =>
              trackEvent("join_us_click", {
                click_location: "navbar",
                page_path: window.location.pathname,
              })
            }
          >
            <Button
              variant={useSolidAppearance ? "default" : "secondary"}
              className={cn(
                "rounded-full px-6 font-semibold",
                !useSolidAppearance &&
                  // ds-allow: media-overlay — translucent white pill CTA on dark hero photo
                  "bg-white/10 hover:bg-white/20 text-white border-white/20 backdrop-blur-sm",
              )}
            >
              {t("common.join-us")}
            </Button>
          </Link>
        </div>

        {/* Mobile Menu Toggle */}
        <div className="flex items-center gap-2 md:hidden">
          <LanguageSwitcher isScrolled={useSolidAppearance} />
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className={cn(
              "inline-flex items-center justify-center rounded-md p-2 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 transition-colors cursor-pointer",
              useSolidAppearance
                ? "text-foreground hover:bg-accent"
                : // ds-allow: media-overlay — unscrolled hero mobile menu toggle sits over dark photography
                  "text-white hover:bg-white/15",
            )}
            aria-label={t("navbar.toggle-menu")}
            aria-expanded={isOpen}
          >
            {isOpen ? (
              <X className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Menu className="h-6 w-6" aria-hidden="true" />
            )}
          </button>
        </div>
      </Container>

      {/* Mobile Menu */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 bg-background border-b border-border p-4 md:hidden flex flex-col gap-4 shadow-overlay">
          {menuItems.map((item) => (
            <Link
              key={item.groupLink.slug}
              href={`/${item.groupLink.slug}`}
              className="text-lg font-medium py-2 border-b border-border/50 text-foreground/80 hover:text-primary"
              onClick={() => setIsOpen(false)}
            >
              {item.groupName}
            </Link>
          ))}
          <ThemeToggle variant="menu" labels={themeLabels} />
          <Link
            href="/come-meet-us"
            onClick={() => {
              setIsOpen(false);
              trackEvent("join_us_click", {
                click_location: "navbar_mobile",
                page_path: window.location.pathname,
              });
            }}
          >
            <Button className="w-full rounded-full">
              {t("common.join-us")}
            </Button>
          </Link>
        </div>
      )}
    </nav>
  );
};
