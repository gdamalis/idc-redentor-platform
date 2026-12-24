---
"@idcr/web": patch
---

Allocate free OS ports per run in `design-system:check` (printing the chosen ports and verifying child-owned startup) so concurrent worktrees can run design-system checks at the same time without port collisions.
