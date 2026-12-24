# ICR-33: Validate contact form & likes inputs with Zod and HTML-escape email templates

## Acceptance criteria reading

1. **AC1 — `apps/web/src/components/features/contact-form/contactFormAction.ts` validates inputs with Zod and preserves all existing `CONTACT_FORM_KEYS` outcomes:**
   Extract pure Zod schemas and a validation helper into `apps/web/src/components/features/contact-form/contactFormSchema.ts` (keeping `contactFormAction.ts` strictly `"use server"` with only its `async function handleContactFormSubmission` export, as required by Next.js App Router):
   - Export `CONTACT_FORM_LIMITS` (`nameMax: 200`, `emailMax: 254`, `subjectMax: 200`, `messageMax: 5_000`), `contactDetailsSchema`, `contactEmailSchema`, `requiredFieldsSchema`, and `parseContactForm(formData: FormData, requiredFields: readonly string[])` returning a discriminated union (`{ readonly ok: true; readonly data: ContactDetails } | { readonly ok: false; readonly messageKey: ContactFormKey }`).
   - Read only the relevant fields (`name`, `email`, `subject`, `message`, plus any entry in `requiredFields`) via `formData.get(key)` (converting `null` to `undefined`), avoiding both prototype-chain lookups and interference from Next.js internal `$ACTION_*` FormData keys.
   - Validate in deterministic order to preserve every `CONTACT_FORM_KEYS` outcome:
     1. Validate `requiredFields` with `requiredFieldsSchema` (`z.array(z.string().min(1)).max(20)`). Invalid `requiredFields` returns `ERROR_UNEXPECTED`.
     2. Reject non-string `FormData` entries (e.g., `File`) on any known contact field or required field via `z.string().optional()` → returns `ERROR_UNEXPECTED`.
     3. Validate every field listed in `requiredFields` with `z.string().trim().min(1)` (rejecting missing, empty, or whitespace-only values) → returns `ERROR_REQUIRED_FIELDS` **before** checking email format.
     4. When `email` is non-empty after trimming, validate with `contactEmailSchema` (`z.string().trim().max(254).email()`) → returns `ERROR_INVALID_EMAIL`. When `email` is omitted/empty and not listed in `requiredFields`, allow `""` (preserving existing behavior).
     5. Validate `contactDetailsSchema` (`name`, `email`, `subject`, `message` trimmed, optional fields defaulting to `""`, bounded by `CONTACT_FORM_LIMITS`, with single-line `name` and `subject` rejecting `\r`/`\n` to prevent email header injection) → returns `ERROR_UNEXPECTED` on failure.
   - Update `handleContactFormSubmission` in `apps/web/src/components/features/contact-form/contactFormAction.ts` to call `parseContactForm(formData, requiredFields)` (removing the hand-rolled required-field loop and `isValidEmail` regex), while keeping existing persistence/email orchestration and outcomes unchanged (`SUCCESS_MESSAGE` when DB succeeds even if email fails, `ERROR_SAVE_FAILED` when DB fails, `ERROR_UNEXPECTED` on unexpected throws).

2. **AC2 — `apps/web/src/app/api/likes/route.ts` validates `GET` and `POST` inputs with Zod and returns HTTP `400` for malformed JSON or invalid `slug`:**
   - Add `apps/web/src/app/api/likes/schema.ts` (keeping `route.ts` compliant with Next.js App Router route-export rules) exporting `likesQuerySchema` and `likesBodySchema`, both validating `{ slug: slugSchema }` using `slugSchema` from `@idcr/content` (lowercase kebab-case, 1–256 chars, rejecting empty/whitespace, non-strings/objects such as Mongo operator payloads `{ "$ne": "" }`, uppercase, spaces, path traversal, HTML/script tags, and overlong strings).
   - In `GET /api/likes`, validate `{ slug: request.nextUrl.searchParams.get("slug") }` with `likesQuerySchema.safeParse(...)`; return HTTP `400` (`{ error: "Invalid slug" }`) without calling `getLikes` on failure.
   - In `POST /api/likes`, parse the JSON body defensively (`try { rawBody = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }`), then validate `rawBody` with `likesBodySchema.safeParse(...)` and return HTTP `400` (`{ error: "Invalid slug" }`) without calling `toggleLike` or minting a `_visitor_id` cookie on failure.
   - Preserve the existing `503` fail-soft contract when `getLikes`/`toggleLike` returns `{ ok: false, reason: "db-unavailable" }`, and preserve the outer `try/catch` returning HTTP `500` (`{ error: "Internal Server Error" }`) for genuine unexpected runtime throws.

3. **AC3 — `apps/web/src/templates/template-engine.ts` HTML-escapes plain-text placeholders by default (including `$`-safe replacement) so HTML/script payloads in contact-form `name`, `email`, `subject`, and `message` are neutralized while preserving line breaks and keeping `broadcast` (`body`, `footer`, `{{{RESEND_UNSUBSCRIBE_URL}}}`) and `post-notification` (`imageBlock`) rendering intact:**
   - Extract a zero-dependency `escapeHtml(text: string): string` helper (`&`, `<`, `>`, `"`, `'`) into `apps/web/src/utils/escapeHtml.ts` and re-export it from `apps/web/src/utils/predica/helpers.ts` so `apps/web` has one canonical escaper with no domain inversion.
   - Refactor `renderTemplate(templateName: string, variables: Readonly<Record<string, string>>): string` in `apps/web/src/templates/template-engine.ts`:
     - Keep the existing 2-argument call signature backward-compatible for all callers and tests.
     - Look up templates via `Object.hasOwn(TEMPLATES, templateName)` so prototype property names (`"toString"`, `"constructor"`) are rejected cleanly.
     - Never mutate the caller's `variables` object; compute local `currentYear` (`variables.currentYear ?? new Date().getFullYear().toString()`) and `baseUrl` (`variables.baseUrl ?? process.env.NEXT_PUBLIC_BASE_URL ?? ""`).
     - Perform **single-pass**, **`$`-safe** replacement using `/(?<!\{)\{\{([a-zA-Z0-9_]+)\}\}(?!\})/g` with a replacer function `(match, key) => ...` and `Object.hasOwn(resolvedVariables, key)` lookup:
       - Triple-brace tokens like `{{{RESEND_UNSUBSCRIBE_URL}}}` are structurally excluded by the lookbehind/lookahead and survive intact.
       - Special replacement patterns (`$&`, `$1`, `$'`, `` $` ``, `$$`) in variable values are inserted verbatim (never interpreted by `String.prototype.replace`).
       - Single-pass execution prevents second-pass template injection (e.g., `{{baseUrl}}` inside user-submitted `name` or `message` is never expanded).
     - **Escape all plain-text placeholders by default** with `escapeHtml(value)`.
     - Maintain small, explicit, static per-template allowlists in `template-engine.ts`:
       - `RAW_PLACEHOLDERS`: `broadcast` → `["body", "footer"]`, `post-notification` → `["imageBlock"]`, `contact-form` → none (all placeholders escaped).
       - `MULTILINE_PLACEHOLDERS`: `contact-form` → `["message"]`, which runs `escapeHtml(value).replace(/\r?\n/g, "<br>")` so HTML/script tags are neutralized first and `\n` / `\r\n` line breaks render reliably across email clients.
       - For `broadcast`'s `footer` (whose `BROADCAST_CHROME` copy intentionally carries `&copy; {{currentYear}} ...`), resolve `/(?<!\{)\{\{currentYear\}\}(?!\})/g` inside `footer` using `() => escapeHtml(currentYear)` so `{{currentYear}}` resolves regardless of variable key order without running a second pass over `body` or plain-text fields.
   - Update `apps/web/src/service/contact-form-email.service.ts` to pass raw `message` (removing `.replace(/\n/g, "<br>")`) to `renderTemplate("contact-form", ...)` so line breaks are converted to `<br>` only **after** HTML-escaping (while `plainTextContent` stays plain text).
   - Update `apps/web/src/service/post-notification.email.ts` to escape `content.imageUrl` via `escapeHtml(content.imageUrl)` when building `imageBlock` so quotes/markup in `imageUrl` cannot break out of `<img src="...">`.

4. **AC4 — Unit tests cover the new Zod schemas, malformed JSON handling, and HTML-escaping / injection payloads:**
   Add/expand Vitest suites covering `contactFormSchema` + `handleContactFormSubmission`, `likesQuerySchema`/`likesBodySchema` + `GET`/`POST /api/likes`, `renderTemplate`, `sendContactFormEmail`, and `buildPostNotificationEmail`, while keeping existing tests (`email.test.ts`, `broadcast.template.test.ts`, `templates.brand.test.ts`, `broadcast.service.test.ts`, `helpers.test.ts`) green.

5. **AC5 — Full local verification stack passes:**
   `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` all pass cleanly.

### Out of scope

- Changing visual UI of `ContactForm.tsx` or adding new i18n keys to `apps/web/public/locales/*.json`.
- Adding rate limiting, honeypots, or CAPTCHA to forms or `/api/likes`.
- Modifying `apps/admin`, `packages/content`, or `packages/ui`.
- Unifying `contact.service.ts` throw vs. result-union contracts (tracked in ICR-34) or standardizing other route handlers (tracked in ICR-35).

## Files to add or change, and tests

### Production files

- **`apps/web/src/utils/escapeHtml.ts`** (add) — Canonical zero-dependency HTML escaper (`&`, `<`, `>`, `"`, `'`) for `apps/web`.
- **`apps/web/src/utils/predica/helpers.ts`** (change) — Import and re-export `escapeHtml` from `@src/utils/escapeHtml` (removes duplicate implementation while preserving existing exports).
- **`apps/web/src/components/features/contact-form/contactFormSchema.ts`** (add) — Zod schemas (`CONTACT_FORM_LIMITS`, `contactDetailsSchema`, `contactEmailSchema`, `requiredFieldsSchema`) and pure `parseContactForm(formData, requiredFields)` returning `{ ok: true; data: ContactDetails } | { ok: false; messageKey: ContactFormKey }`.
- **`apps/web/src/components/features/contact-form/contactFormAction.ts`** (change) — Replace manual required-field loop and `isValidEmail` regex with `parseContactForm(formData, requiredFields)`; preserve all `CONTACT_FORM_KEYS` outcomes and DB/email failure semantics.
- **`apps/web/src/app/api/likes/schema.ts`** (add) — `likesQuerySchema` and `likesBodySchema` reusing `slugSchema` from `@idcr/content`.
- **`apps/web/src/app/api/likes/route.ts`** (change) — Validate `GET` query params and `POST` JSON body with Zod; catch malformed JSON in `POST` and return HTTP `400`; keep `503` fail-soft and `500` unexpected-throw handling intact.
- **`apps/web/src/templates/template-engine.ts`** (change) — Single-pass, non-mutating, `$`-safe placeholder renderer escaping plain-text placeholders by default via `escapeHtml`, preserving line breaks after escaping for `contact-form` `message`, allowing static trusted HTML placeholders (`broadcast`: `body`, `footer` with `{{currentYear}}` resolved; `post-notification`: `imageBlock`), and leaving `{{{RESEND_UNSUBSCRIBE_URL}}}` untouched.
- **`apps/web/src/service/contact-form-email.service.ts`** (change) — Pass plain `message` to `renderTemplate("contact-form", ...)` instead of pre-converting `\n` to `<br>`.
- **`apps/web/src/service/post-notification.email.ts`** (change) — Escape `content.imageUrl` with `escapeHtml(content.imageUrl)` before interpolating into `imageBlock`.

### Tests (and how each fails on the old code)

- **`apps/web/src/components/features/contact-form/contactFormAction.test.ts`** (change) — Expand tests to cover:
  1. Direct schema/helper coverage (`parseContactForm`, `contactDetailsSchema`, `contactEmailSchema`) and action outcomes for whitespace-only required fields (`ERROR_REQUIRED_FIELDS`), required-before-email precedence (`ERROR_REQUIRED_FIELDS`), non-string `FormData` (`File`) values (`ERROR_UNEXPECTED`), overlong `name`/`subject`/`message` (`ERROR_UNEXPECTED`) and overlong `email` (`ERROR_INVALID_EMAIL`), CR/LF header-injection attempts in `name`/`subject` (`ERROR_UNEXPECTED`), optional omitted fields defaulting to `""`, trimmed values forwarded to `sendContactForm`/`sendContactFormEmail`, Next.js `$ACTION_*` hidden keys tolerated, and DB save failure (`ERROR_SAVE_FAILED`).
  - _Fails on old code:_ Old `contactFormAction.ts` treats whitespace-only strings and `File` objects as valid truthy values, has no max-length caps or CR/LF checks, does not trim values, passes `undefined` for omitted optional fields, and does not export `contactFormSchema.ts`.
- **`apps/web/src/app/api/likes/route.test.ts`** (change) — Update and expand tests to cover:
  1. Direct `likesQuerySchema` and `likesBodySchema` validation tests (valid kebab-case slugs vs. invalid slugs).
  2. `GET /api/likes` returning `400` without calling `getLikes` for missing, empty, whitespace, uppercase, spaces, `<script>`, `../etc/passwd`, and >256-char slugs.
  3. `POST /api/likes` returning `400` without calling `toggleLike` or minting `_visitor_id` for malformed JSON (`"{not json"`, empty body `""`), non-object JSON (`null`, `[]`, `"post-1"`), non-string/object slugs (`123`, `{ "$ne": "" }`), and invalid slug strings (uppercase, `<script>`, `../`, >256 chars).
  4. Genuine unexpected runtime throw (e.g., `toggleLike` or `getLikes` throwing) still returning `500` `{ error: "Internal Server Error" }` (not laundered into `400` or `503`).
  - _Fails on old code:_ Old `POST /api/likes` returns `500` for malformed JSON (`{not json`), and old `GET`/`POST` accept arbitrary non-empty strings (uppercase, `<script>`, `../`, 257-char strings) and forward them to `getLikes`/`toggleLike`.
- **`apps/web/src/templates/template-engine.test.ts`** (add) — Unit tests covering:
  1. Default HTML-escaping of `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`, `&`, `"`, `'` across `contact-form` `name`, `email`, `subject`, `message`, `title`, and `baseUrl`.
  2. Line-break preservation (`\n` and `\r\n` → `<br>`) in `contact-form` `message` after escaping, with zero unescaped tags and zero `&lt;br&gt;`.
  3. `$`-safe replacement (`$&`, `$1`, `$'`, `` $` ``, `$$`) preserved verbatim without backreference corruption.
  4. Single-pass safety: `{{baseUrl}}` / `{{email}}` in user values are NOT expanded into server values.
  5. Immutability of caller's `variables` object, blank `NEXT_PUBLIC_BASE_URL` fallback (no literal `"undefined"`), and rejection of unknown or prototype template names (`"toString"`, `"constructor"`).
  6. `broadcast` preserving raw `body`, raw `footer` (`&copy;` + `{{currentYear}}` resolved even when `currentYear` precedes `footer`), and `{{{RESEND_UNSUBSCRIBE_URL}}}`, while HTML-escaping `postalAddress`, `logoAlt`, and `unsubscribeLabel`.
  7. `post-notification` preserving raw `imageBlock` while HTML-escaping `title`, `excerpt`, `ctaUrl`, and `ctaLabel`.
  - _Fails on old code:_ Old `renderTemplate` does not HTML-escape any placeholder, mutates caller `variables`, interprets `$&`/`$$` replacement tokens, performs multi-pass replacement allowing `{{baseUrl}}` expansion, does not convert `\n` to `<br>`, outputs literal `"undefined"` when `NEXT_PUBLIC_BASE_URL` is unset, and resolves `"toString"` via `TEMPLATES["toString"]`.
- **`apps/web/src/service/contact-form-email.service.test.ts`** (add) — Verifies `sendContactFormEmail` neutralizes HTML/script payloads in `name`, `email`, `subject`, and `message`, renders `\n` / `\r\n` as `<br>` in HTML while preserving plain text in `text`, and preserves `$`-patterns verbatim.
  - _Fails on old code:_ Old `sendContactFormEmail` injects raw `<script>`/`<img>` tags into `html` and corrupts `$&`/`$$`.
- **`apps/web/src/service/post-notification.email.test.ts`** (change) — Add test verifying `title`, `excerpt`, and `imageUrl` containing HTML/attribute breakout characters (`"`, `<script>`, `&`) are escaped in `html` while keeping the valid `<img>` wrapper intact.
  - _Fails on old code:_ Old `buildPostNotificationEmail` interpolates `content.imageUrl`, `title`, and `excerpt` unescaped into `html`.

## Assumptions

- **Reuse `@idcr/content`'s `slugSchema` for `/api/likes` (`GET` and `POST`):** All published blog posts and sermons enforce `slugSchema` (lowercase kebab-case, 1–256 chars) in `packages/content/src/schemas/editorial-types.ts`, and `apps/web/e2e/blog/fail-soft-likes-mongo.spec.ts` uses kebab-case slugs (`probe-health-check`), so `slugSchema` matches every real content slug while blocking arbitrary/injection input. Settled by `packages/content/src/schemas/common.ts`, `packages/content/src/schemas/editorial-types.ts`, and the scout brief.
- **Contact form validation precedence, caps, and key mapping:** Existing `CONTACT_FORM_KEYS` are preserved with zero new i18n keys: missing/whitespace-only required fields map to `ERROR_REQUIRED_FIELDS` (checked before email format); non-empty invalid or >254-char emails map to `ERROR_INVALID_EMAIL`; non-string (`File`) entries, overlong `name` (>200) / `subject` (>200) / `message` (>5000), and CR/LF characters in single-line `name`/`subject` map to `ERROR_UNEXPECTED`. Extra Next.js internal FormData keys (`$ACTION_*`) are ignored by reading only known + required keys via `formData.get(...)`. Settled by AC1, `apps/web/src/i18n/messageKeys/contactForm.ts`, `apps/web/src/components/features/contact-form/contactFormAction.test.ts`, and `apps/web/src/app/api/subscribe/email.test.ts`.
- **Post-escape `<br>` conversion in `template-engine.ts` for `contact-form` `message`:** Converting `\r?\n` to `<br>` inside `template-engine.ts` **after** `escapeHtml(value)` (and removing the pre-replace in `contact-form-email.service.ts`) guarantees HTML/script payloads are neutralized whether `renderTemplate("contact-form", ...)` is called directly or via `sendContactFormEmail`, while preserving line breaks even in email clients that strip `<style>` / `white-space: pre-wrap`. Settled by AC3, `apps/web/src/templates/contact-form.template.ts`, and `apps/web/src/service/contact-form-email.service.ts`.
- **Static per-template raw-HTML allowlist in `template-engine.ts`:** Keeping a fixed internal allowlist (`broadcast`: `body`, `footer`; `post-notification`: `imageBlock`; `contact-form`: none) preserves the 2-argument `renderTemplate(templateName, variables)` signature used by all callers and tests (`broadcast.template.test.ts`, `templates.brand.test.ts`, `broadcast.service.ts`, `post-notification.email.ts`), avoids colliding with Resend's triple-brace `{{{RESEND_UNSUBSCRIBE_URL}}}` syntax, and prevents callers from opting untrusted contact fields out of escaping. Settled by AC3 and existing template tests.
- **No `.changeset/*.md` file for `chore`:** `commitType` is `chore`, which maps to no changeset bump in `docs/architecture/versioning.md`. Settled by `docs/architecture/versioning.md` and the anchor context.
- **No committed Playwright e2e spec file:** Live post-merge verification runs against `qa.env.staging` respecting `liveIntegrationPolicy: "no-POST"` for email-sending forms and using safe invalid-input `400` probes on `/api/likes` that reject before touching MongoDB or minting cookies. Settled by `CLAUDE.md` and `yoke.config.json`.

## Documents to update

- **`docs/architecture/forms-and-email.md`** — Update `Contact form → Validation`, `Email notification`, and `Template engine` sections to document Zod validation (`contactFormSchema.ts`), default HTML-escaping + `$`-safe single-pass replacement in `template-engine.ts`, post-escape `<br>` handling for `contact-form` `message`, static raw-HTML placeholders (`broadcast` `body`/`footer`, `post-notification` `imageBlock`), and `imageUrl` escaping in `post-notification.email.ts`.
- **`docs/architecture/likes-and-mongodb.md`** — Update `The API route (src/app/api/likes/route.ts)` and `The fail-soft likes contract (ICR-111)` sections to document Zod validation reusing `@idcr/content`'s `slugSchema`, HTTP `400` for malformed JSON or invalid `slug`, and HTTP `500` reserved for genuine unexpected runtime throws (no longer malformed JSON).
- **`docs/architecture/code-patterns-and-conventions.md`** — Move ICR-33 from "Still open" to "Resolved" (all public boundaries now validate with Zod and `template-engine.ts` HTML-escapes plain-text placeholders by default) and add current status notes under §5.4 and §7.

## Production steps

### At release time

None.

### Not at release time

None.
