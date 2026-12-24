import type { RichTextDoc } from "../rich-text/spec";

/**
 * Policy month placeholders copied from `docs/product/privacy-policy.md` that must be replaced
 * with a real month and year before any topic can be published (ICR-246).
 */
export const UNFILLED_MONTH_PLACEHOLDERS = [
  "[MES Y AÑO DE ESTE CAMBIO]",
  "[MONTH AND YEAR OF THIS CHANGE]",
] as const;

/** Zod custom issue message code emitted by `topicPublishableSchema` on a placeholder hit. */
export const UNFILLED_MONTH_PLACEHOLDER_CODE =
  "unfilled-month-placeholder" as const;

interface RichTextNodeLike {
  readonly text?: unknown;
  readonly content?: unknown;
}

const normalizeForMatch = (text: string): string =>
  text.replace(/[\s\u00a0]+/g, " ").toLowerCase();

const NORMALIZED_PLACEHOLDERS: readonly string[] =
  UNFILLED_MONTH_PLACEHOLDERS.map(normalizeForMatch);

const containsPlaceholder = (text: string): boolean => {
  const normalized = normalizeForMatch(text);
  return NORMALIZED_PLACEHOLDERS.some((placeholder) =>
    normalized.includes(placeholder),
  );
};

/**
 * Returns `true` when `value` contains either bracketed month placeholder. Matching collapses
 * whitespace runs (including no-break spaces) to a single space and ignores case. For a
 * `RichTextDoc`, each top-level block's text nodes are joined iteratively (matching
 * `extractPlainTextFromRichText`) so a placeholder split across inline marks is still detected,
 * while halves separated across top-level blocks are not merged.
 */
export function hasUnfilledMonthPlaceholder(
  value: string | RichTextDoc | undefined,
): boolean {
  if (value === undefined) return false;
  if (typeof value === "string") return containsPlaceholder(value);
  if (!Array.isArray(value.content)) return false;

  for (const topNode of value.content) {
    const pieces: string[] = [];
    const stack: RichTextNodeLike[] = [topNode as RichTextNodeLike];
    while (stack.length > 0) {
      const node = stack.pop();
      if (!node || typeof node !== "object") continue;
      if (typeof node.text === "string") {
        pieces.push(node.text);
      }
      if (Array.isArray(node.content)) {
        for (let i = node.content.length - 1; i >= 0; i -= 1) {
          stack.push(node.content[i] as RichTextNodeLike);
        }
      }
    }
    if (pieces.length > 0 && containsPlaceholder(pieces.join(""))) {
      return true;
    }
  }

  return false;
}
