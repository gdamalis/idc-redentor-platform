import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Typography } from "./Typography";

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

    for (const label of ["Title", "Paragraph", "Caption", "Overline", "Quote"]) {
      const el = screen.getByText(label);
      expect(el.className).not.toMatch(/(?:bg|text|border)-gray-/);
    }

    expect(screen.getByText("Title").className).toContain("text-foreground");
    expect(screen.getByText("Paragraph").className).toContain("text-foreground");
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
});
