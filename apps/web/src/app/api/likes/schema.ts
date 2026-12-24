import { slugSchema } from "@idcr/content";
import { z } from "zod";

export const likesQuerySchema = z.object({
  slug: slugSchema,
});

export const likesBodySchema = z.object({
  slug: slugSchema,
});
