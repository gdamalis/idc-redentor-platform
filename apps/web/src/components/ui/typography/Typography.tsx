import React from "react";
import { cn } from "@idcr/ui";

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
  readonly variant:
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
    | "overline"
    | "blockquote";
  readonly id?: string;
  readonly className?: string;
  readonly children: React.ReactNode;
}

const VARIANT_STYLES: Readonly<Record<TypographyProps["variant"], string>> = {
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
  overline: "font-sans text-xs uppercase text-muted-foreground",
  blockquote:
    "font-sans text-lg md:text-xl italic py-4 px-6 border-l-4 border-border bg-muted/50 text-foreground/90 rounded-r-lg",
};

export const Typography = ({
  component,
  className,
  variant,
  id,
  children,
}: TypographyProps) => {
  const Component = component;

  return (
    <Component id={id} className={cn(VARIANT_STYLES[variant], className)}>
      {children}
    </Component>
  );
};
