# ICR-33 Implementation Plan

Spec: [`ICR-33-security-validate-contact-form-likes.md`](./ICR-33-security-validate-contact-form-likes.md)

> **Notes on repo conventions:**
>
> - Follow functional-first style (`CLAUDE.md`): no classes, `interface` over `type` for object shapes, `const` maps over enums, `??` over `||`, always `await` Next.js runtime APIs (`cookies()`).
> - Next.js App Router constraints: `"use server"` modules (`contactFormAction.ts`) may only export `async` functions; Route Handler modules (`route.ts`) may only export HTTP verb handlers and Next route config. Keep exported Zod schemas in sibling files (`contactFormSchema.ts`, `schema.ts`).
> - `commitType` is `chore`, so no `.changeset/*.md` file is required (`docs/architecture/versioning.md`).
> - `tasks/lessons.md` is gitignored (`.gitignore`): record a local note in `<mainRepoRoot>/tasks/lessons.md` only if a non-obvious pitfall surfaces during implementation (never stage it).

## Checkpoint 1 — Validate contact form inputs with Zod (AC1, AC4)

- **Files touched:**
  - `apps/web/src/components/features/contact-form/contactFormSchema.ts` (new)
  - `apps/web/src/components/features/contact-form/contactFormAction.ts`
  - `apps/web/src/components/features/contact-form/contactFormAction.test.ts`
- **Work:**
  1. Create `apps/web/src/components/features/contact-form/contactFormSchema.ts` exporting:
     - `CONTACT_FORM_LIMITS` (`nameMax: 200`, `emailMax: 254`, `subjectMax: 200`, `messageMax: 5_000`).
     - `requiredFieldsSchema` (`z.array(z.string().min(1)).max(20)`), `contactEmailSchema` (`z.string().trim().max(254).email()`), and `contactDetailsSchema` (`name`/`subject` trimmed single-line strings with no `\r`/`\n` and max 200, `email` trimmed max 254, `message` trimmed max 5000, optional omitted fields defaulting to `""`).
     - `parseContactForm(formData: FormData, requiredFields: readonly string[])` returning a discriminated union (`{ readonly ok: true; readonly data: ContactDetails } | { readonly ok: false; readonly messageKey: ContactFormKey }`):
       - Validates `requiredFields` via `requiredFieldsSchema` (`ERROR_UNEXPECTED` on failure).
       - Reads known contact fields + `requiredFields` via `formData.get(key)` (converting `null` → `undefined`, ignoring Next.js `$ACTION_*` entries and avoiding prototype lookups).
       - Rejects non-string (`File`) values via Zod (`ERROR_UNEXPECTED`).
       - Validates every field in `requiredFields` with `z.string().trim().min(1)` **before** checking email format (`ERROR_REQUIRED_FIELDS`).
       - Validates non-empty trimmed `email` with `contactEmailSchema` (`ERROR_INVALID_EMAIL`).
       - Validates normalized values with `contactDetailsSchema` (`ERROR_UNEXPECTED`).
  2. Update `apps/web/src/components/features/contact-form/contactFormAction.ts` to replace the hand-rolled loop and `isValidEmail` regex with `parseContactForm(formData, requiredFields)`, preserving DB-first success semantics and every `CONTACT_FORM_KEYS` outcome.
  3. Expand `apps/web/src/components/features/contact-form/contactFormAction.test.ts` to cover the Zod schemas directly and all new validation/edge branches (whitespace-only required fields, required-before-email precedence, `File` entries, length caps, CR/LF injection in `name`/`subject`, omitted optional fields, trimming, Next.js `$ACTION_*` keys, and DB failure).
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/components/features/contact-form/contactFormAction.test.ts src/app/api/subscribe/email.test.ts`
  - `pnpm lint`
  - `pnpm type-check`
- **Commit message:** `chore(ICR-33): validate contact form action inputs with Zod`

## Checkpoint 2 — Validate `/api/likes` GET & POST inputs with Zod (AC2, AC4)

- **Files touched:**
  - `apps/web/src/app/api/likes/schema.ts` (new)
  - `apps/web/src/app/api/likes/route.ts`
  - `apps/web/src/app/api/likes/route.test.ts`
- **Work:**
  1. Create `apps/web/src/app/api/likes/schema.ts` exporting `likesQuerySchema` and `likesBodySchema`, both validating `{ slug: slugSchema }` where `slugSchema` is imported from `@idcr/content`.
  2. Update `apps/web/src/app/api/likes/route.ts`:
     - In `GET`: validate `{ slug: request.nextUrl.searchParams.get("slug") }` with `likesQuerySchema.safeParse(...)`; return `NextResponse.json({ error: "Invalid slug" }, { status: 400 })` on failure.
     - In `POST`: parse JSON inside a dedicated `try/catch` returning `NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })` on syntax/parse failure, then validate with `likesBodySchema.safeParse(rawBody)` returning `NextResponse.json({ error: "Invalid slug" }, { status: 400 })` on failure (before calling `toggleLike` or setting `_visitor_id`).
     - Keep `503` fail-soft and outer `500` unexpected-error handling intact.
  3. Update `apps/web/src/app/api/likes/route.test.ts`:
     - Add direct `likesQuerySchema` / `likesBodySchema` unit tests.
     - Update the malformed JSON (`{not json`) assertion from `500` to `400` (plus empty body `""`), verifying `toggleLike` is not called and `_visitor_id` is not minted.
     - Add invalid `slug` `400` tests for both `GET` and `POST` (missing, empty, whitespace, non-string/Mongo operator object `{ "$ne": "" }`, uppercase, spaces, `../etc/passwd`, `<script>`, 257-char slug).
     - Add explicit `500` regression tests proving unexpected runtime throws (e.g., `toggleLike`/`getLikes` rejecting) still return `500` `{ error: "Internal Server Error" }`.
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/app/api/likes/route.test.ts`
  - `pnpm lint`
  - `pnpm type-check`
- **Commit message:** `chore(ICR-33): validate likes route inputs with Zod`

## Checkpoint 3 — HTML-escape email templates by default with `$`-safe single-pass replacement (AC3, AC4)

- **Files touched:**
  - `apps/web/src/utils/escapeHtml.ts` (new)
  - `apps/web/src/utils/predica/helpers.ts`
  - `apps/web/src/templates/template-engine.ts`
  - `apps/web/src/service/contact-form-email.service.ts`
  - `apps/web/src/service/post-notification.email.ts`
  - `apps/web/src/templates/template-engine.test.ts` (new)
  - `apps/web/src/service/contact-form-email.service.test.ts` (new)
  - `apps/web/src/service/post-notification.email.test.ts`
- **Work:**
  1. Create `apps/web/src/utils/escapeHtml.ts` with the canonical `& < > " '` escaper and re-export it from `apps/web/src/utils/predica/helpers.ts`.
  2. Refactor `apps/web/src/templates/template-engine.ts`:
     - Validate `templateName` with `Object.hasOwn(TEMPLATES, templateName)`.
     - Avoid mutating caller `variables`; build a local variables record with `currentYear` (`variables.currentYear ?? new Date().getFullYear().toString()`) and `baseUrl` (`variables.baseUrl ?? process.env.NEXT_PUBLIC_BASE_URL ?? ""`).
     - Replace placeholders in a single pass via `/(?<!\{)\{\{([a-zA-Z0-9_]+)\}\}(?!\})/g` and a `$`-safe replacer function checking `Object.hasOwn(resolvedVariables, key)`:
       - Default: `escapeHtml(value)`.
       - `MULTILINE_PLACEHOLDERS` (`contact-form`: `message`): `escapeHtml(value).replace(/\r?\n/g, "<br>")`.
       - `RAW_PLACEHOLDERS` (`broadcast`: `body`, `footer`; `post-notification`: `imageBlock`): pass raw HTML through; for `broadcast` `footer`, resolve `/(?<!\{)\{\{currentYear\}\}(?!\})/g` with `() => escapeHtml(currentYear)`.
       - Triple-brace `{{{RESEND_UNSUBSCRIBE_URL}}}` is never matched and survives untouched.
  3. Update `apps/web/src/service/contact-form-email.service.ts` to pass raw `message` (without `.replace(/\n/g, "<br>")`) to `renderTemplate("contact-form", ...)`.
  4. Update `apps/web/src/service/post-notification.email.ts` to escape `content.imageUrl` via `escapeHtml(content.imageUrl)` when constructing `imageBlock`.
  5. Add `apps/web/src/templates/template-engine.test.ts` and `apps/web/src/service/contact-form-email.service.test.ts`, and expand `apps/web/src/service/post-notification.email.test.ts` to cover HTML/script payloads, line-break preservation, `$`-safe replacement, single-pass template-injection immunity, immutability, prototype-key safety, `broadcast` (`body`, `footer`, `{{{RESEND_UNSUBSCRIBE_URL}}}`), and `post-notification` (`imageBlock` + escaped `imageUrl`).
- **Verification steps:**
  - `pnpm --filter @idcr/web test src/templates/ src/service/contact-form-email.service.test.ts src/service/post-notification.email.test.ts src/service/broadcast.service.test.ts src/utils/predica/helpers.test.ts`
  - `pnpm lint`
  - `pnpm type-check`
- **Commit message:** `chore(ICR-33): HTML-escape email template placeholders by default`

## Checkpoint 4 — Update architecture docs, record any lessons, and run full local verification stack (AC5)

- **Files touched:**
  - `docs/architecture/forms-and-email.md`
  - `docs/architecture/likes-and-mongodb.md`
  - `docs/architecture/code-patterns-and-conventions.md`
  - (No `.changeset/*.md` file — `chore` commits take no changeset per `docs/architecture/versioning.md`.)
  - (`tasks/lessons.md` — gitignored; record a local lesson in `<mainRepoRoot>/tasks/lessons.md` only if a non-obvious pitfall surfaces, or explicitly note "nothing learned" in the handoff; never stage it.)
- **Work:**
  1. Update `docs/architecture/forms-and-email.md` (`Contact form → Validation`, `Email notification`, and `Template engine`) to match shipped Zod validation and default HTML-escaping / `$`-safe single-pass template rendering.
  2. Update `docs/architecture/likes-and-mongodb.md` (`The API route` and `The fail-soft likes contract`) to reflect Zod `slugSchema` validation, HTTP `400` for malformed JSON or invalid `slug`, and HTTP `500` reserved for unexpected runtime throws.
  3. Update `docs/architecture/code-patterns-and-conventions.md` to mark ICR-33 resolved in the validation table and add current status notes under §5.4 and §7.
  4. Run the full local verification stack.
- **Verification steps:**
  - `pnpm type-check`
  - `pnpm lint`
  - `pnpm test:local`
  - `pnpm build:local`
- **Commit message:** `docs(ICR-33): update forms, likes, and code-patterns docs`

## Checkpoint 5 — End-to-end / live verification (AC1, AC2, AC3)

- **Files touched:** None (executed post-merge on `qa.env.staging` per `yoke.config.json`; no committed Phase 1 Playwright specs).
- **Verification steps:**
  1. Against `https://staging.idcredentor.org`:
     - `GET /api/likes` (missing slug), `GET /api/likes?slug=INVALID_SLUG`, `GET /api/likes?slug=..%2Fetc%2Fpasswd` → HTTP `400` JSON error.
     - `POST /api/likes` with raw malformed body `{not json` → HTTP `400` JSON error, no `_visitor_id` `Set-Cookie`.
     - `POST /api/likes` with `{ "slug": "<script>" }` and `{ "slug": { "$ne": "" } }` → HTTP `400` JSON error, no `_visitor_id` `Set-Cookie`.
     - `GET /api/likes?slug=<published-blog-slug>` → HTTP `200` `{ count, hasLiked }` (regression check for valid kebab-case slugs).
  2. Respecting `qa.env.staging.liveIntegrationPolicy: "no-POST"` (never send live email on staging), verify the contact form renders on `/es-AR/come-meet-us` and `/en-US/come-meet-us` with client-side validation intact, while relying on the unit-test suite for `handleContactFormSubmission` and `renderTemplate` / `sendContactFormEmail` HTML-escaping assertions.
- **Commit message:** None (verification-only checkpoint).
