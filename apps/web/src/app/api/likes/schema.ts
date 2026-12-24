import { LIMITS, slugSchema } from "@idcr/content";
import { z } from "zod";

const LIKE_SLUG_PREFIXES = ["predicas/"] as const;
const MAX_LIKE_SLUG_LENGTH =
  LIMITS.slugMax +
  Math.max(...LIKE_SLUG_PREFIXES.map((prefix) => prefix.length));

function stripAllowedLikePrefix(value: string): string {
  for (const prefix of LIKE_SLUG_PREFIXES) {
    if (value.startsWith(prefix)) {
      return value.slice(prefix.length);
    }
  }
  return value;
}

/**
 * Valid like keys for `GET`/`POST /api/likes`:
 * - Blog posts use a bare `@idcr/content` `slugSchema` (`<slug>`).
 * - Sermons namespace their like key as `predicas/<slug>`.
 */
export const likeSlugSchema = z
  .string()
  .min(1)
  .max(MAX_LIKE_SLUG_LENGTH)
  .refine(
    (value) => slugSchema.safeParse(stripAllowedLikePrefix(value)).success,
    { message: "Must be a lowercase kebab-case slug or predicas/<slug>" },
  );

export const likesQuerySchema = z.object({
  slug: likeSlugSchema,
});

export const likesBodySchema = z.object({
  slug: likeSlugSchema,
});
