import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { expectTokensInBothThemes } from "../../test-utils/tokens";
import { Typography, type TypographyProps } from "./Typography";

describe("Typography", () => {
  it("applies font-serif on h1–h3 and font-sans on h4 and body variants", () => {
    render(
      <>
        <Typography component="h1" variant="h1">
          Heading 1
        </Typography>
        <Typography component="h2" variant="h2">
          Heading 2
        </Typography>
        <Typography component="h3" variant="h3">
          Heading 3
        </Typography>
        <Typography component="h4" variant="h4">
          Heading 4
        </Typography>
        <Typography component="p" variant="body">
          Body text
        </Typography>
        <Typography component="span" variant="caption">
          Caption text
        </Typography>
      </>,
    );

    expect(screen.getByText("Heading 1").className).toContain("font-serif");
    expect(screen.getByText("Heading 2").className).toContain("font-serif");
    expect(screen.getByText("Heading 3").className).toContain("font-serif");
    expect(screen.getByText("Heading 4").className).toContain("font-sans");
    expect(screen.getByText("Body text").className).toContain("font-sans");
    expect(screen.getByText("Caption text").className).toContain("font-sans");
  });

  it("uses semantic design tokens with zero raw gray-* classes", () => {
    render(
      <>
        <Typography component="h2" variant="h2">
          Title
        </Typography>
        <Typography component="p" variant="body1">
          Paragraph
        </Typography>
        <Typography component="span" variant="caption">
          Caption
        </Typography>
        <Typography component="span" variant="overline">
          Overline
        </Typography>
        <Typography component="blockquote" variant="blockquote">
          Quote
        </Typography>
      </>,
    );

    for (const label of [
      "Title",
      "Paragraph",
      "Caption",
      "Overline",
      "Quote",
    ]) {
      const el = screen.getByText(label);
      expect(el.className).not.toMatch(/(?:bg|text|border)-gray-/);
    }

    expect(screen.getByText("Title").className).toContain("text-foreground");
    expect(screen.getByText("Paragraph").className).toContain(
      "text-foreground",
    );
    expect(screen.getByText("Caption").className).toContain(
      "text-muted-foreground",
    );
    expect(screen.getByText("Overline").className).toContain(
      "text-muted-foreground",
    );
    const quote = screen.getByText("Quote");
    expect(quote.className).toContain("bg-muted/50");
    expect(quote.className).toContain("border-border");
  });

  it("does not bake prose vertical margins into h2, body, or blockquote primitives", () => {
    render(
      <>
        <Typography component="h2" variant="h2">
          Heading
        </Typography>
        <Typography component="p" variant="body">
          Body
        </Typography>
        <Typography component="blockquote" variant="blockquote">
          Blockquote
        </Typography>
      </>,
    );

    const heading = screen.getByText("Heading");
    expect(heading.className).not.toMatch(/\b(?:md:)?m[tyb]-\d+\b/);

    const body = screen.getByText("Body");
    expect(body.className).not.toMatch(/\bmb-4\b/);

    const quote = screen.getByText("Blockquote");
    expect(quote.className).not.toMatch(/\bmy-4\b/);
  });

  it("adds the display and small steps without touching the existing variants", () => {
    render(
      <>
        <Typography component="h1" variant="display">
          Display
        </Typography>
        <Typography component="span" variant="small">
          Small
        </Typography>
      </>,
    );

    const display = screen.getByText("Display");
    expect(display.className).toContain("font-serif");
    expect(display.className).toContain("text-5xl");
    expect(display.className).toContain("md:text-6xl");
    const small = screen.getByText("Small");
    expect(small.className).toContain("text-2xs");
    expect(small.className).toContain("text-muted-foreground");
  });

  // Pixel guard: the twelve pre-existing variants render the exact classes the
  // website used before the move (ICR-247 "no visual change").
  const EXISTING: ReadonlyArray<readonly [TypographyProps["variant"], string]> =
    [
      ["h1", "font-serif text-4xl font-bold text-foreground"],
      ["h2", "font-serif text-3xl font-bold text-foreground"],
      ["h3", "font-serif text-xl md:text-2xl font-bold text-foreground"],
      ["h4", "font-sans text-lg font-bold text-foreground"],
      ["h5", "font-sans text-base font-bold text-foreground"],
      ["h6", "font-sans text-base font-semibold text-foreground"],
      [
        "body",
        "font-sans text-lg leading-7 sm:text-xl sm:leading-8 text-foreground",
      ],
      ["body1", "font-sans text-base text-foreground"],
      ["body2", "font-sans text-sm text-foreground"],
      ["caption", "font-sans text-xs text-muted-foreground"],
      ["overline", "font-sans text-xs uppercase text-muted-foreground"],
      [
        "blockquote",
        "font-sans text-lg md:text-xl italic py-4 px-6 border-l-4 border-border bg-muted/50 text-foreground/90 rounded-r-lg",
      ],
    ];

  it.each(EXISTING)(
    "keeps the %s variant classes unchanged",
    (variant, classes) => {
      render(
        <Typography component="p" variant={variant}>
          Sample
        </Typography>,
      );
      expect(screen.getByText("Sample").className).toBe(classes);
    },
  );

  it.each([...EXISTING.map(([v]) => v), "display", "small"] as const)(
    "%s uses colour tokens declared in both themes",
    (variant) => {
      render(
        <Typography component="p" variant={variant}>
          Themed
        </Typography>,
      );
      expectTokensInBothThemes(screen.getByText("Themed").className);
    },
  );

  it("merges a caller className after the variant classes", () => {
    render(
      <Typography component="h2" variant="h1" className="mb-4">
        Merged
      </Typography>,
    );
    expect(screen.getByText("Merged").className).toContain("mb-4");
  });
});
