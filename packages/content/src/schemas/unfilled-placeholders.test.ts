import { describe, expect, it } from "vitest";
import type { RichTextDoc } from "../rich-text/spec";
import {
  hasUnfilledMonthPlaceholder,
  UNFILLED_MONTH_PLACEHOLDER_CODE,
  UNFILLED_MONTH_PLACEHOLDERS,
} from "./unfilled-placeholders";

describe("hasUnfilledMonthPlaceholder", () => {
  it("exports the expected code and both canonical placeholders", () => {
    expect(UNFILLED_MONTH_PLACEHOLDER_CODE).toBe("unfilled-month-placeholder");
    expect(UNFILLED_MONTH_PLACEHOLDERS).toEqual([
      "[MES Y AÑO DE ESTE CAMBIO]",
      "[MONTH AND YEAR OF THIS CHANGE]",
    ]);
  });

  it("matches case-insensitively and across no-break spaces or whitespace runs", () => {
    expect(
      hasUnfilledMonthPlaceholder(
        "Likes before [month and year of this change] are pruned.",
      ),
    ).toBe(true);
    expect(
      hasUnfilledMonthPlaceholder(
        "Antes de [MES Y AÑO DE ESTE\u00a0CAMBIO] se borran.",
      ),
    ).toBe(true);
    expect(
      hasUnfilledMonthPlaceholder("Antes de [mes   y  año  de este cambio]."),
    ).toBe(true);
  });

  it("matches when a placeholder is split across marks within the same paragraph", () => {
    const splitDoc: RichTextDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Antes de [MES Y AÑO " },
            {
              type: "text",
              text: "DE ESTE CAMBIO]",
              marks: [{ type: "bold" }],
            },
          ],
        },
      ],
    };
    expect(hasUnfilledMonthPlaceholder(splitDoc)).toBe(true);
  });

  it("returns false for undefined, empty docs, unrelated brackets, and halves split across paragraphs", () => {
    expect(hasUnfilledMonthPlaceholder(undefined)).toBe(false);
    expect(hasUnfilledMonthPlaceholder("")).toBe(false);
    expect(
      hasUnfilledMonthPlaceholder("Vigente desde enero de 2027 [nota]."),
    ).toBe(false);

    const emptyDoc: RichTextDoc = {
      type: "doc",
      content: [{ type: "paragraph" }],
    };
    expect(hasUnfilledMonthPlaceholder(emptyDoc)).toBe(false);

    const splitAcrossParagraphs: RichTextDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "[MES Y AÑO" }],
        },
        {
          type: "paragraph",
          content: [{ type: "text", text: "DE ESTE CAMBIO]" }],
        },
      ],
    };
    expect(hasUnfilledMonthPlaceholder(splitAcrossParagraphs)).toBe(false);
  });
});
