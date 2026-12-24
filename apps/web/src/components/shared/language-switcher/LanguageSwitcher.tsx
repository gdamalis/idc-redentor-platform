"use client";

import {
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@idcr/ui";
import { i18n, type Locale } from "@src/i18n/config";
import { Link, usePathname } from "@src/i18n/routing";
import { ChevronDown, Globe } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

export interface LanguageSwitcherProps {
  readonly isScrolled?: boolean;
}

export function LanguageSwitcher({
  isScrolled = false,
}: LanguageSwitcherProps) {
  const pathname = usePathname();
  const currentLocale = useLocale();
  const t = useTranslations("common");
  const currentCode = currentLocale?.split("-")[0]?.toUpperCase() ?? "ES";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`${t("language")}: ${currentCode}`}
          className={cn(
            "inline-flex items-center justify-center gap-x-1.5 rounded-md px-3 py-2 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 text-sm font-semibold cursor-pointer transition-colors hover:text-primary relative after:content-[''] after:absolute after:left-0 after:-bottom-1 after:h-[2px] after:w-0 after:bg-primary after:transition-all hover:after:w-full focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            // ds-allow: media-overlay — unscrolled hero navbar sits over dark photography
            isScrolled ? "text-foreground/80" : "text-white/90",
          )}
        >
          <Globe aria-hidden="true" className="size-4 transition-colors" />
          <span>{currentCode}</span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 transition-colors"
          />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="min-w-24">
        {i18n.locales
          .filter((locale) => locale !== currentLocale)
          .map((locale) => (
            <DropdownMenuItem key={locale} asChild>
              <Link
                href={pathname}
                locale={locale as Locale}
                scroll={false}
                className="w-full"
              >
                {locale.split("-")[0]?.toUpperCase()}
              </Link>
            </DropdownMenuItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
