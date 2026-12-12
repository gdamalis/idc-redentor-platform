# End-to-end tests (Playwright)

Two kinds of suites live here.

**Per-ticket specs.** The `qa-runner` agent authors `e2e/<area>/<slug>.spec.ts` per ticket on
**heavy** QA depth (`e2e/public`, `e2e/blog` and `e2e/api` hold none until a ticket adds them), and
they run against the PR's **Vercel preview deployment** (`BASE_URL` env), never production.

**Design-system suite (`e2e/design-system/`, ICR-251).** Screenshots, axe and the production guard
for the live catalog at `/design-system`. It has its own config (`playwright.design-system.config.ts`),
is excluded from `playwright.config.ts` (`pnpm e2e` never runs it, and never against a preview), and
runs only through `pnpm design-system:check` / `pnpm design-system:update`, which start local servers
from a production build and run Playwright inside the pinned Docker image. See
`docs/architecture/design-system.md` §10.

Project names (see `yoke.config.json` → `playwrightProjectMap`):

- `e2ePublic` — `e2e/public/*.spec.ts` (home, community, come-meet-us, who-is-jesus)
- `e2eBlog` — `e2e/blog/*.spec.ts`
- `apiForms` — `e2e/api/forms*.spec.ts` (contact, subscribe, revalidate, draft)
- `apiLikes` — `e2e/api/likes*.spec.ts`

Run: `pnpm e2e` (all) or `pnpm e2e --project=e2eBlog`.
