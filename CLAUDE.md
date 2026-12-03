# Clientoro

## Overview

Open-source HoneyBook/Dubsado alternative for service businesses (photographers, wedding pros, coaches, designers): inquiry forms, proposals, contracts with e-sign, invoices with Stripe deposits, scheduling and a client portal. Free Docker self-host and a paid multi-tenant cloud from the same image.

`CLAUDE_CODE_PROMPT.md` is the source of truth (product, stack, milestones). `PROGRESS.md` says which milestone is next. The GTM and business plan is in `docs/internal/gtm-plan.md` (gitignored, local only).

## Stack

- TypeScript (strict), Next.js 16 App Router with Cache Components and Partial Prefetching, React 19, Tailwind CSS 4
- UI: shadcn/ui components (Radix base, copied into `src/components/ui`, ours to edit), lucide icons
- PostgreSQL 16 + Drizzle ORM (migrations in `src/db/migrations`)
- Better Auth 1.7 (Drizzle adapter, plural table names, UUID ids)
- Files: local disk (a Docker volume in compose, `data/storage` in dev) or any S3-compatible service (`STORAGE_DRIVER=s3`); email: React Email + nodemailer (SMTP, SES, or log); PDFs: pdf-lib + fontkit
- Payments: each studio's own Stripe account and key (`stripe` SDK), behind `PaymentGateway`; jobs: pg-boss
- Scheduling: optional Google Calendar free/busy (env-flagged, fetch-based, no SDK)
- Tests: Vitest with PGlite (in-memory Postgres, no Docker); Playwright from M03
- pnpm 12, Node 22 (`.nvmrc`; local machine runs Node 24, which also works)
- Deploy: `docker compose up` (web, worker, postgres, mailpit; files on the `storage-data` volume); cloud uses the same image with `DEPLOYMENT=cloud`

## Commands

- Install: `pnpm install`
- Dev: `pnpm dev` (needs `DATABASE_URL` to a Postgres 16 and `BETTER_AUTH_SECRET` in `.env`)
- Test: `pnpm test`
- E2E: `pnpm e2e` against a running app (see `e2e/README.md`; `PW_CHANNEL=chrome` uses installed Chrome; payments use the local Stripe stand-in `e2e/fake-stripe.mjs`)
- Lint: `pnpm lint` (ESLint + Prettier check); fix formatting with `pnpm format`
- Typecheck: `pnpm typecheck` (runs `next typegen` first)
- Build: `pnpm build` (also bundles the worker into `dist/worker.mjs`)
- New migration after a schema change: `pnpm db:generate`; apply: `pnpm db:migrate`
- Seed: `pnpm db:seed` (bundles, then runs `dist/seed.mjs`; needs `DEMO_PASSWORD`). Docker: `docker compose run --rm web seed`
- Self-host: `cp .env.example .env`, set secrets, `docker compose up`
- Secret scan: `py -m pre_commit run --all-files` (bare `pre-commit` is not on PATH here)

## Structure

```
src/app/(marketing)/   public pages: home, cornerstone pages, /pricing, /ai-information (shared layout with footer); src/app/llms.txt and robots.ts
src/lib/marketing/     facts.ts (every price, source and claim; one CHECKED_ON date), llms.ts (llms.txt text; repo copy llms.txt must match)
src/components/marketing/ page blocks: Lead, PlanTable, ComparisonTable, Verdicts, FaqList + faqSchema, JsonLd
src/lib/templates/     photography-contract.ts (one source: in-app body, download text, disclaimer), files.ts (DOCX and PDF); routes under src/app/downloads/
src/lib/export/        workspace export (zip of data.json, manifest.json, files/); per-table column lists, audit_log row
src/lib/demo/          seed.ts: the Northlight Studio demo, through the real data functions; src/seed/ is its runner
src/app/(auth)/        /login, /signup
src/app/(studio)/app/  authenticated studio UI under /app; actions.ts holds its server actions
src/app/(portal)/p/    client-facing pages by private token: /p/proposal/[token], /p/contract/[token] (+ /pdf), /p/invoice/[token], /p/questionnaire/[token]; portal home /p/[token] and /p/[token]/projects/[projectId] (+ /files/[fileId]); portal-actions.ts
src/app/(portal)/f/    hosted and embeddable lead forms (/f/[token], ?embed=1); /b/[token] booking pages; public-actions.ts
src/app/api/           Better Auth handler, /api/health, webhooks later
src/db/                schema.ts, client.ts (lazy pg pool), migrations/
src/components/studio/ studio UI pieces (ActionForm/Field, stage badge and stepper, notes, timeline)
src/lib/               auth-config.ts (createAuth factory), auth.ts (app instance), session.ts (studio context), workspaces.ts
src/lib/crm/           clients, projects, notes, activity: workspace-scoped data functions; validation.ts (zod), stages.ts
src/lib/docs/          packages, proposals, contracts (send, sign, read signed PDF), default contract text
src/lib/billing/       invoices, payment schedule, Stripe connection (studio's own key), webhooks, reminders job, emails
src/lib/subscription/  cloud subscriptions to Clientoro (Polar): config, signature check, access (trial, read-only), webhook; not studio payments
src/lib/payments/      PaymentGateway interface (memory for tests) and the Stripe implementation
src/lib/crypto.ts      field encryption (ENCRYPTION_KEY, AES-256-GCM) for stored secrets
src/lib/forms/         form fields and conditions (fields.ts, shared by browser and server), lead forms, questionnaires
src/lib/portal/        portal links (hashed tokens, expiry, revoke), token-scoped data, project files, messages
src/lib/scheduling/    slot maths (slots.ts, time zones via @date-fns/tz), booking links and bookings, Google Calendar free/busy
src/lib/import/        importer: CSV decode and parse (csv.ts, papaparse), column mapping and dates (mapping.ts), import runs (imports.ts), PDFs and template rebuild (documents.ts, unpdf), optional AI client (ai.ts)
src/db/fixtures/       invented sample files (imports/); no real personal data
src/lib/workflows/     workflow steps and defaults (steps.ts), studio editing (workflows.ts), the run engine (engine.ts: tick, startRuns, processRun)
src/worker/            pg-boss worker, bundled by scripts/build-worker.mjs into dist/worker.mjs
src/lib/esign/         hashing and public tokens, merge fields, contract text blocks
src/lib/pdf/           signed contract PDF (pdf-lib + DejaVu Sans from assets/fonts)
src/lib/storage/       Storage interface: memory (tests), local disk, S3-compatible; server.ts picks one from env (local by default)
src/lib/email/         Mailer interface: memory (tests); server.ts picks smtp, ses or log from env
src/emails/            React Email templates
e2e/                   Playwright specs (see e2e/README.md); screenshots in test-results/screens
src/proxy.ts           optimistic redirect to /login for /app without a session cookie
src/test/              test helpers: db.ts (PGlite with migrations), factories.ts
scripts/               migrate.mjs (runtime migrator used in Docker), build-worker.mjs (bundles the worker and the seed)
docker/                entrypoint.sh (web | worker | migrate | seed)
```

## Conventions

- Read `node_modules/next/dist/docs/` before using a Next.js API; this version differs from older training data.
- Cache Components: anything that reads the request (session, headers) sits inside `<Suspense>`. Read `headers()` before touching env or the DB, so prerendering stops there.
- Nothing connects to the DB or reads secrets at import time; `next build` must work without a database.
- Tenancy: every business table has `workspace_id`. Get the workspace from `requireStudioContext()` and scope every query by it. A new user never joins an existing workspace implicitly.
- Child tables reference parents with a composite foreign key `(workspace_id, parent_id)` against a unique `(workspace_id, id)`, so cross-workspace links fail in the database. Server actions never take a workspace id from the client.
- Design ("Fuji morning"): tokens live in `src/app/globals.css`. The owner's palette runs dawn to dusk, and so does the pipeline: canvas `#F4EAE2`, Inquiry `#ECC8B8`, Proposal `#C0B7BE`, Booked `#7989A7`, Delivered `#3E5079` (also `primary`, the rail and buttons). Square corners everywhere (2px, set through the `--radius-*` tokens), no pill shapes. Stages appear as square swatches (`StageSwatch`, `STAGE_BG`, `STAGE_TEXT`). Hanken Grotesk: light weight, large page titles (`type-display`); IBM Plex Mono only for dates, counts and times (`type-data`). Layout: a narrow indigo rail with the logo mark, icon nav and a vertical wordmark; "New inquiry" sits top right. The contour-band gradient (`ContourSky`) is the one bold element: auth, home and the empty Today page only. Sections open with a dark hairline, not a card. Avoid: rounded cards, pill buttons, shadows, logo top left in a white sidebar, all-caps labels, `A · B` meta strings. Dark styles apply only under a `.dark` class (light only for now).
- A `"use client"` module can only export components to server code. Put shared helpers and constants in plain modules (e.g. `src/lib/format.ts`).
- Legal records: a sent contract's frozen text, its document hash, a signed contract and every `signature_events` row are protected by database triggers (migration 0002). Never work around them; void and resend instead. They also stop a workspace cascade delete once a signature exists: studio deletion is a manual request until the owner sets a retention period (see `docs/export.md`).
- Signing is one transaction (lock, integrity check, build and store PDF, audit row, status, stage). Emails go after commit and never undo a signature.
- Storage and mail are injected like `db`: data functions take a `Storage`/`Mailer`/`buildPdf` argument; only actions and routes call `getStorage()`/`getMailer()`.
- Payments: studios connect their own Stripe account by pasting their own key (stored encrypted). There is no Clientoro Stripe account or Connect platform (Stripe isn't available to the operator in Israel; owner decision 2026-12-02). Only the signed webhook marks a payment paid. Payments and sent invoices are protected by triggers (migration 0003). Data functions take a `GatewayFactory` like `db`; only actions and routes call `billingConfig()`.
- Forms: `visibleFields` decides which questions show, in the browser and on the server; hidden answers are never stored. Lead forms always keep their name and email questions. Only `/f/*` may be framed (next.config.ts).
- Workflows: triggers are read from `activity_events`, so any new trigger must write its activity row in the same transaction as the change. A run is unique per (workflow, event); each step runs in a transaction that locks the run row, and emails go after commit through the outer connection, never the transaction. Send steps skip when the document already exists. Never rely on pg-boss singleton keys for idempotency. See `docs/workflows.md`.
- Importer: an import writes only `client_created`/`project_created` activity, never a workflow trigger kind. Payments and invoices are never imported (totals go in a note). Report rows hold line number, outcome and reason only; the stored CSV rows are deleted when the import runs. Imported PDFs live in `import_documents` (studio-only, never the portal). The AI client is injected (`AiClient`), configured only by `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL`, and its output always becomes a draft validated by the existing form and package schemas. Never call competitor export headers verified. See `docs/migrate-honeybook.md`.
- Bookings: never trust a posted start time; `bookSlot` recomputes slots under a lock on the workspace row. Overlaps count across all of a workspace's links, buffers included. Calendar access is injected (`CalendarAccess`) like the payment gateway.
- Public pages identify everything from the token. Never accept a workspace, contract or client id from the browser on `/p` routes. The portal's project and file ids in the URL are only filters inside the token's workspace and client: go through `src/lib/portal/scoped.ts` (or `resolvePortalToken` + `getPortalProject`) in every page, action and route, so a revoked or expired link fails everywhere.
- Portal links: only the SHA-256 of the token is stored; multi-use for 14 days; revoking marks every link the client has, expired ones too. Files: the storage key is built from the file id, the content type from the extension allowlist; downloads are attachments with `no-store`.
- E-signature copy: "simple electronic signature". Never claim qualified/advanced signatures or "legally binding everywhere" (see `docs/e-signatures.md`).
- Forms: use `ActionForm` + `Field` from `src/components/studio/form.tsx`. Actions return `FormState` (field errors) or redirect.
- Sign-up policy: self-host closes sign-up after the first user unless `ALLOW_SIGNUP=true` (then each user gets a separate workspace). Cloud is always open.
- Code under test takes a `db` argument (type `AnyDb`) so tests run on PGlite with the same migrations. No test-only branches in app code.
- Money: integer minor units plus ISO 4217 code. Dates in UTC; event dates are plain dates in the workspace time zone.
- Schema changes only through Drizzle migrations. Never edit an applied migration.
- Secrets only in `.env` (gitignored). `.env.example` uses `change-me` placeholders; the app refuses a `BETTER_AUTH_SECRET` that starts with `change-me`.
- Cookies are Secure when `APP_URL` is https, so plain-http self-hosts still work.
- Public text: no personal or employer names. Competitor names in plain text only, with the "not affiliated" line. Never claim HIPAA compliance.
- Marketing: every price or competitor claim comes from `src/lib/marketing/facts.ts` with a source; never invent a price. Change a price only after re-checking the vendor page and moving `CHECKED_ON`, then regenerate `llms.txt` (`UPDATE_LLMS=1 pnpm exec vitest run src/lib/marketing`) and update the README table (a test compares them). Public copy follows the build: own-key Stripe (not Connect), cloud not open yet (prices approved 2026-12-03: Solo $12/$120, Studio $29/$290), no SMS or custom domains, simple electronic signatures, not HIPAA. Marketing pages stay static: no session, headers or `new Date()`. No approved domain yet, so no canonical URLs or sitemap.
- Templates: downloads use [bracketed] blanks and carry the lawyer-review disclaimer inside the file; the in-app body uses only `MERGE_FIELDS`. Never call a template lawyer-approved or binding.
- Coolify: `docker-compose.coolify.yml` must keep the same app variables as `docker-compose.yml` (a test checks). Leave `docker-compose.yml` as the one-command self-host.
- Export: every workspace table is in `EXPORT_TABLES` (a test compares it with the schema). A new column whose name looks secret must be in `omit` or `keep`. Never export live public tokens, hashes used for rate limits, or anything from `accounts`, `sessions`, `stripe_connections`, `calendar_connections` or `portal_links`.
- Cloud billing (`src/lib/subscription/`, see `docs/cloud-billing.md`): Polar subscriptions, cloud only, on when every `POLAR_*` variable is set; otherwise the cloud stays a free preview. Self-host is never gated. Access comes from `getAccess` (trial end and subscription), never from `workspaces.plan`. A subscription is written only by `applyWebhookEvent`. Every studio action that creates, changes or sends uses `requireWritableStudio()`; only actions that take access away (revoke portal access, disconnect Stripe or Calendar) and plan actions use `requireStudioContext()`. Client-facing paths (`/p`, `/f`, `/b`, Stripe webhooks) are never gated. The worker pauses workflows and reminders for read-only studios, and `automations_resume_at` keeps a returning studio from sending a backlog. Legal pages (`/privacy`, `/dpa`) are drafts: no entity name, no compliance claims.
- Demo seed: goes through data functions only (triggers protect signed contracts and payments), sends no email, refuses cloud mode and a missing or `change-me` `DEMO_PASSWORD`, and is idempotent by the `northlight-studio` slug. For throwaway instances only.
- Files are LF (`.gitattributes`). Commits: one per milestone, `mNN: <short goal>`.

## Notes

- Owner approvals pending (see `PROGRESS.md`): name, domain, owning entity, retention period, legal review. Cloud prices approved 2026-12-03; Polar approved 2026-12-02. Licence AGPL-3.0 + CLA approved 2026-12-02.
- No Docker on this machine. The `compose-smoke` CI job builds the image and runs `docker compose up` on every push (first passed 2026-12-02, run 46891920531): health, login page, and a write to the storage volume from web and worker.
- Next milestone: see `PROGRESS.md`.
