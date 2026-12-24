# ICR-168: Remove stale package version from website footer

## Acceptance criteria

1. **Remove `package.json` import and version suffix from `Footer.tsx`**
   `apps/web/src/components/shared/footer/Footer.tsx` no longer imports `../../../../package.json`
   (currently line 9) and no longer renders `| v{packageJson.version}` after `t("footer.copyright")`
   (currently lines 140–143). The copyright `<p>` renders only
   `&copy; {new Date().getFullYear()} {t("footer.copyright")}`, with no version string and no
   trailing `|` separator. No other runtime UI component in `apps/web`, `apps/admin`, or `packages/`
   renders `package.json` versions.

2. **Clean localized copyright line on the rendered website (`es-AR` and `en-US`)**
   On the deployed `idc-redentor-web` environment (preview/staging), loading both `/es-AR` and
   `/en-US` shows the localized footer copyright text with no `| v<version>` suffix, no stale
   version number, and no stray `|` separator:
   - `es-AR`: `© <year> Iglesia de Cristo Redentor. Todos los derechos reservados.`
   - `en-US`: `© <year> Redentor Church of Christ. All rights reserved.`
     The sibling `footer.poweredBy` paragraph remains rendered beside it.

3. **Unit test coverage in `Footer.test.tsx`**
   `apps/web/src/components/shared/footer/Footer.test.tsx` asserts that `Footer` renders the
   copyright text without `apps/web/package.json`'s version, without any `v<semver>` / semver
   number, and without a trailing `|` separator.

4. **Document UI omission and traceability sources in `docs/architecture/versioning.md`**
   `docs/architecture/versioning.md` documents that neither `apps/web` nor `apps/admin` renders
   `package.json` versions in user-facing UI (because `[skip ci]` release commits are skipped by
   Vercel and package versions do not map one-to-one to batched production releases) and explains
   where package and deployed-build traceability live instead:
   - **Package versions & history:** Changesets per-package git tags (`@idcr/web@x.y.z`, etc.) and
     per-app `CHANGELOG.md` files.
   - **Deployed commit traceability:** Vercel deployment metadata (Git integration for previews and
     staging; `scripts/deploy-prod.sh` uploading `git archive HEAD` with
     `--meta githubCommitSha=<sha>` for production).
   - **Production release lineage:** Linear releases in the `idc-redentor-platform` pipeline
     (`idc-redentor-platform/YYYY.M.N`, cross-linked to `./deployments.md`).

5. **`.github/workflows/release.yml` remains unchanged**
   `.github/workflows/release.yml` stays manual `workflow_dispatch`-only (zero automatic `push` or
   `pull_request` triggers) and preserves `[skip ci]` in the release commit message
   (`chore(release): version packages [skip ci]`).

6. **All local checks pass**
   `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` exit `0` on the final
   branch state.

## Files and tests

### Files to change

- `apps/web/src/components/shared/footer/Footer.tsx`
  - Delete `import packageJson from "../../../../package.json";` (line 9).
  - Replace lines 140–143:
    ```tsx
    <p>
      &copy; {new Date().getFullYear()} {t("footer.copyright")}
    </p>
    ```
- `apps/web/src/components/shared/footer/Footer.test.tsx`
  - Import `packageJson` from `../../../../package.json` in the test file only (for asserting that
    the real package version string does not appear in rendered output).
  - Add a new `it(...)` test inside `describe("Footer", ...)` reusing `FOOTER_CONTENT` and the
    existing `next-intl`, `next/image`, and `@src/i18n/routing` mocks.
- `docs/architecture/versioning.md`
  - Add a short section (e.g. `## Why package versions are not shown in UI`) covering AC 4 with a
    relative link to [`deployments.md`](./deployments.md).

### Files to add

- `.changeset/icr-168-remove-stale-footer-version.md`
  - `"@idcr/web": patch` changeset noting the removal of the stale `package.json` version suffix
    from the public website footer.

### Files explicitly untouched (out of scope)

- `.github/workflows/release.yml` (AC 5; sensitive path)
- `scripts/deploy-prod.sh` (sensitive path)
- `apps/web/package.json` (sensitive path)
- `apps/web/public/locales/es-AR.json` and `apps/web/public/locales/en-US.json` (sensitive path;
  `footer.copyright` is already standalone in both locales)
- `apps/admin/**` (does not render a package version)

### Tests and how they fail on the old code

- **`apps/web/src/components/shared/footer/Footer.test.tsx` — `"renders the copyright notice without a package version or trailing pipe separator"`**
  - Renders `<Footer content={FOOTER_CONTENT} />`.
  - Queries the copyright paragraph via `screen.getByText(/footer\.copyright/)` (matching the file's
    `useTranslations` mock, which returns keys verbatim).
  - Computes `year = new Date().getFullYear()` and asserts:
    1. Exact normalized copyright text:
       `expect(copyright.textContent?.replace(/\s+/g, " ").trim()).toBe(\`© \${year} footer.copyright\`)`.
    2. No trailing or embedded pipe separator: `expect(copyright.textContent).not.toContain("|")`.
    3. No rendered `apps/web/package.json` version:
       `expect(copyright.textContent).not.toContain(packageJson.version)`.
    4. No semver / `v<semver>` suffix:
       `expect(copyright.textContent).not.toMatch(/\bv?\d+\.\d+\.\d+\b/i)`.
    5. The sibling powered-by line remains present:
       `expect(screen.getByText("footer.poweredBy")).toBeInTheDocument()`.
  - **How it fails on the old code:** On `origin/main`, `Footer.tsx:140-143` renders
    `© <year> footer.copyright | v1.32.3` (using `apps/web/package.json`'s `version`). Assertion 1
    fails because the actual text includes ` | v1.32.3`, and assertions 2, 3, and 4 also fail
    because `|`, `packageJson.version` (`1.32.3`), and `v1.32.3` are all present in the paragraph.
- **Existing test in `apps/web/src/components/shared/footer/Footer.test.tsx`**
  - `"applies >=44px mobile touch target classes to all navigation and contact links"` stays
    unchanged and continues to pass.

## Assumptions

- **Option 2 (remove footer version display) is final; no build SHA or env var is rendered in the
  footer.** Settled by the 2026-12-24 ruling in `.yoke/runs/_project/owner-brief-pending.md`
  (`ICR-168: Remove stale footer version display instead of rendering build SHA`) and the refined
  ticket acceptance criteria.
- **No locale message edits are needed.** Settled by inspecting
  `apps/web/public/locales/es-AR.json:67-69` and `apps/web/public/locales/en-US.json:67-69`:
  `footer.copyright` is already a complete standalone sentence in both locales with no `|` or
  version token, matching the ticket's `Out of scope`.
- **Changeset bump is `"@idcr/web": patch`.** Settled by `docs/architecture/versioning.md`
  (`fix` → `patch`), the ticket's `commitType: fix`, and the fact that only `apps/web` runtime code
  changes.
- **QA targets `idc-redentor-web` (`apps/web`) only, at `standard` depth.** Settled by
  `yoke.config.json` (`qa.apps` maps `apps/web` changes to `preview` / `staging`; `apps/admin` and
  `packages/` are untouched; ticket `qaDepth` is `standard`).
- **No `/design-system` catalog screenshot baseline changes are needed.** Settled by repo
  inspection (scout brief): `apps/web/e2e/design-system/` does not render `Footer`, so
  `pnpm build:local` (including `pnpm design-system:check`) passes against existing baselines.
- **The missing `@idcr/content` row in `docs/architecture/versioning.md` (`## The packages`) is
  left untouched.** Settled by ticket scope boundaries: updating unrelated package-table rows is
  out of scope for `ICR-168`.

## Documents to update

- `docs/architecture/versioning.md` — add a concise section explaining that user-facing UI in both
  apps intentionally omits `package.json` versions (avoiding stale `[skip ci]` display) and listing
  where package and deployed-build traceability live (Changesets tags/`CHANGELOG.md`, Vercel
  deployment metadata / `scripts/deploy-prod.sh`, and Linear releases).

Grep across `docs/` confirms no other project document references a footer version display.

## Production steps

### At release time

None.

### Not at release time

None.
