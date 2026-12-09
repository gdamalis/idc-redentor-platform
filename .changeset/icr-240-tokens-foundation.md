---
"@idcr/ui": patch
"@idcr/admin": minor
---

Complete the shared design tokens and fix dark-mode contrast. `@idcr/ui` now ships the derived
`--gold` and status tokens, semantic feedback tokens (`info`, `warning`, `success`, `review`, each
`-fg` / `-bg` / `-border`), dark chart colours, light chart colours that clear 3:1, valid Tailwind v4
type tokens (no size change) and a lighter dark `--destructive-text`. Both apps scan `@idcr/ui` with
Tailwind's `@source`. The admin panel's notices, status chips and error text use the new tokens and
are legible in light and dark mode.
