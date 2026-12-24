---
"@idcr/web": patch
"@idcr/content": patch
---

ICR-30: remove dead code (`classNames.ts`, `KeywordTags.tsx`, `constants.ts`) and unused `react-hook-form` / `@hookform/resolvers` dependencies from `@idcr/web`, derive `apps/web` locale lists from `@idcr/content`, and mark `@idcr/content` `"sideEffects": false` alongside `optimizePackageImports` so Zod schemas stay out of client bundles.
