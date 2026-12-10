"use client";

import type { Locale } from "@idcr/content";
import { Badge, Tabs, TabsList, TabsTrigger } from "@idcr/ui";

export interface LocaleTabsProps {
  readonly activeLocale: Locale;
  readonly onChange: (locale: Locale) => void;
  readonly caption: string;
  readonly esLabel: string;
  readonly enLabel: string;
  readonly missingEnCount: number;
  readonly missingEnText?: string;
  readonly errorCounts?: Readonly<Record<Locale, number>>;
}

/**
 * Two-tab content language switcher (`Español` / `English`, `F-editor-ux-decisions.md`
 * §2.4 & §7 #6). Clearly labelled `"Idioma del contenido"` so it stays distinct
 * from the top-bar panel-language switcher.
 */
export function LocaleTabs({
  activeLocale,
  onChange,
  caption,
  esLabel,
  enLabel,
  missingEnCount,
  missingEnText,
  errorCounts,
}: LocaleTabsProps) {
  const esErrors = errorCounts?.["es-AR"] ?? 0;
  const enErrors = errorCounts?.["en-US"] ?? 0;

  const handleValueChange = (next: string) => {
    if (next === "es-AR" || next === "en-US") {
      onChange(next);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border">
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {caption}
      </span>
      <Tabs value={activeLocale} onValueChange={handleValueChange}>
        <TabsList aria-label={caption} className="border-b-0">
          <TabsTrigger
            value="es-AR"
            badge={
              esErrors > 0 ? (
                <Badge
                  variant="destructive"
                  className="min-w-5 justify-center px-1.5 font-semibold"
                >
                  {esErrors}
                </Badge>
              ) : undefined
            }
          >
            <span>{esLabel}</span>
          </TabsTrigger>

          <TabsTrigger
            value="en-US"
            badge={
              enErrors > 0 ? (
                <Badge
                  variant="destructive"
                  className="min-w-5 justify-center px-1.5 font-semibold"
                >
                  {enErrors}
                </Badge>
              ) : undefined
            }
          >
            <span>{enLabel}</span>
            {missingEnCount > 0 && missingEnText && (
              <span className="text-xs text-muted-foreground">
                · {missingEnText}
              </span>
            )}
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
}
