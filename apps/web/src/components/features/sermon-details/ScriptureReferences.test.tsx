import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { ScriptureReferences } from "./ScriptureReferences";

describe("ScriptureReferences", () => {
  it("uses text tokens that clear 4.5:1 on the muted card surface in light mode", () => {
    render(
      <ScriptureReferences
        refs={[
          {
            book: "Juan",
            chapter: 3,
            fromVerse: 16,
            verseContent: "Porque de tal manera amó Dios al mundo",
          } as never,
        ]}
      />,
    );
    const label = screen.getByRole("heading", { name: "scripture" });
    const quote = screen.getByText(/Porque de tal manera/);
    for (const el of [label, quote]) {
      const classes = el.className.split(/\s+/);
      // muted-foreground alone measures 4.48:1 on bg-muted/30 in light mode
      expect(classes).toContain("text-foreground/80");
      expect(classes).toContain("dark:text-muted-foreground");
      expect(classes).not.toContain("text-muted-foreground");
    }
  });
});
