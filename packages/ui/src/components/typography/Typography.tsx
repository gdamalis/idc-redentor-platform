import * as React from "react";

import { cn } from "../../cn";

export interface TypographyProps {
  readonly component:
    | "h1"
    | "h2"
    | "h3"
    | "h4"
    | "h5"
    | "h6"
    | "p"
    | "span"
    | "blockquote";
  readonly variant: TypographyVariant;
  readonly id?: string;
  readonly title?: string;
  readonly className?: string;
  readonly children: React.ReactNode;
}

export type TypographyVariant =
  | "display"
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "h5"
  | "h6"
  | "body"
  | "body1"
  | "body2"
  | "caption"
  | "small"
  | "overline"
  | "blockquote";

/**
 * The type scale (docs/architecture/design-system.md §4a). Sizes are Tailwind
 * steps only, never arbitrary values.
 *
 * | variant    | size (mobile / md+)           | face  | weight   |
 * | ---------- | ----------------------------- | ----- | -------- |
 * | display    | 3rem / 3.75rem                | serif | bold     |
 * | h1         | 2.25rem                       | serif | bold     |
 * | h2         | 1.875rem                      | serif | bold     |
 * | h3         | 1.25rem / 1.5rem              | serif | bold     |
 * | h4         | 1.125rem                      | sans  | bold     |
 * | h5         | 1rem                          | sans  | bold     |
 * | h6         | 1rem                          | sans  | semibold |
 * | body       | 1.125rem / 1.25rem (sm+)      | sans  | regular  |
 * | body1      | 1rem                          | sans  | regular  |
 * | body2      | 0.875rem                      | sans  | regular  |
 * | caption    | 0.75rem, muted                | sans  | regular  |
 * | small      | 0.6875rem (`2xs`), muted      | sans  | regular  |
 * | overline   | 0.75rem, uppercase, muted     | sans  | regular  |
 * | blockquote | 1.125rem / 1.25rem, italic    | sans  | regular  |
 */
const VARIANT_STYLES: Readonly<Record<TypographyVariant, string>> = {
  display:
    "font-serif text-5xl md:text-6xl font-bold leading-tight text-foreground",
  h1: "font-serif text-4xl font-bold text-foreground",
  h2: "font-serif text-3xl font-bold text-foreground",
  h3: "font-serif text-xl md:text-2xl font-bold text-foreground",
  h4: "font-sans text-lg font-bold text-foreground",
  h5: "font-sans text-base font-bold text-foreground",
  h6: "font-sans text-base font-semibold text-foreground",
  body: "font-sans text-lg leading-7 sm:text-xl sm:leading-8 text-foreground",
  body1: "font-sans text-base text-foreground",
  body2: "font-sans text-sm text-foreground",
  caption: "font-sans text-xs text-muted-foreground",
  small: "font-sans text-2xs text-muted-foreground",
  overline: "font-sans text-xs uppercase text-muted-foreground",
  blockquote:
    "font-sans text-lg md:text-xl italic py-4 px-6 border-l-4 border-border bg-muted/50 text-foreground/90 rounded-r-lg",
};

export const Typography = ({
  component,
  className,
  variant,
  id,
  title,
  children,
}: TypographyProps) => {
  const Component = component;

  return (
    <Component
      id={id}
      title={title}
      className={cn(VARIANT_STYLES[variant], className)}
    >
      {children}
    </Component>
  );
};
