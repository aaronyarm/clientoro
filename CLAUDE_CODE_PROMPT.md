# Clientoro — Claude Code build prompt

You are Claude Code. Build Clientoro from an empty repo, one milestone per session. This file is the source of truth. Do not invent a different product, stack, or licence. Do not buy domains, spend money, post publicly, or ship secrets.

Working name: Clientoro (proposed). Repo: github.com/clientoro/clientoro once the owner creates it. Until then, work in this directory.

One-liner (use verbatim in README, package.json description, site `<title>`s, and GitHub topics):

> Open-source HoneyBook & Dubsado alternative. Inquiries, proposals, contracts with e-sign, invoices and Stripe payments, scheduling and a client portal. Self-host free or use our cloud.

Topics: honeybook-alternative, dubsado-alternative, crm, client-portal, e-signature, invoicing, photographers, self-hosted

## 1. Working rules (every session)

- **One milestone per session.** Read this file, the current git log, and any PROGRESS.md. Do only the next unfinished milestone. Do not start the one after it.
- **Commit once at the end of the milestone,** with message `mNN: <short goal>`. Do not rewrite published history. Intermediate WIP commits are fine if you squash or leave them tidy before declaring done.
- **Done means tests and lint pass.** Run the project test script and the linter (and typecheck) before you say the milestone is done. If something fails, fix it or stop and report. Do not claim done with red CI.
- **No secrets in the repo.** Real keys live only in `.env` (gitignored). Commit `.env.example` with dummy values and comments. Never print, commit, or log API keys, Stripe secrets, OAuth tokens, or session cookies.
- **No competitor trademarks in the product name, logo, or favicon.** No honey, bees, or look-alike marks. Competitor names may appear in plain text on comparison/migration pages and in the importer UI, with a "not affiliated" line. No competitor logos. Price and feature claims must be factual, sourced, and dated (Checked on YYYY-MM-DD). If a price is unknown, write "confirm on the vendor site" rather than guessing.
- **Stop and ask** when a decision is listed under "Aaron approves" below, or when you would change the licence, public name, cloud prices, payments model, or spend money. Use the recommended default in code as a stub if you must keep building, and flag it clearly in PROGRESS.md.
- **Do not gate features in the open-source build.** Self-host gets the same product as cloud. Cloud charges for hosting, email deliverability, SMS credits, and a custom domain — not for locking modules.
- **No HIPAA claim, ever.** Add a DPA/privacy stub and a data-export path. Do not describe the product as medical or HIPAA-compliant.
- **UI must look finished.** Photographers and planners buy on looks. Use a clean typographic layout, sensible empty states, and mobile-usable portal and signing pages from the first UI milestone. No "lorem ipsum" in seed or marketing copy.

### Decisions Aaron must approve (stop and ask)

| Decision                    | Recommended default (stub only until approved)                                          |
| --------------------------- | --------------------------------------------------------------------------------------- |
| Name and domain             | Clientoro; clientoro.app (do not purchase)                                              |
| Licence                     | AGPL-3.0 + CLA                                                                          |
| Owning entity / public face | Separate brand; no personal or employer names on the site                               |
| Cloud prices                | Solo $12/mo ($120/yr); Studio $29/mo ($290/yr, up to 5 users, custom domain)            |
| Payments model              | Stripe Connect Standard accounts; no platform fee at launch; no markup on Stripe's fees |
| Community posting identity  | Product account with open disclosure (do not post)                                      |
| Paid search test            | None until asked                                                                        |

## 2. Product summary

Clientoro is a permissive-to-self-host, AGPL open-source client-flow app plus a paid hosted cloud. It replaces the HoneyBook / Dubsado job: inquiry → proposal → contract with e-sign → invoice / deposit → questionnaire → booking, in one client portal.

**Positioning (the wedge):** "Move from HoneyBook or Dubsado in 10 minutes." CSV import of contacts and projects, plus AI rebuild of uploaded proposal, contract, and questionnaire PDFs into editable templates. Every feature on the cheapest plan. Data in an open format. Available worldwide (HoneyBook sells only in US, CA, UK, AU).

**Who it is for, in order:** wedding and portrait photographers; wedding pros (planners, venues, DJs, florists); coaches and doulas; interior designers; VAs and bookkeepers; anyone outside HoneyBook's four countries.

**Business model:** self-host is free and complete. Cloud is the paid product (deliverability, SMS, hosting, custom domain). Same Docker image for both.

## 3. Licence

- Core: **AGPL-3.0-only**. Add `LICENSE` (full AGPL-3.0 text) and a short `CLA.md` (contributor licence agreement; do not invent unusual terms — a standard inbound CLA that lets the owner dual-licence later).
- LICENSE headers on source files are optional; the repo-level licence is required.
- Do not relicense, and do not add a Commons Clause or "source-available" exception.

## 4. Tech stack (required)

| Layer           | Choice                                                                          |
| --------------- | ------------------------------------------------------------------------------- |
| Language        | TypeScript, strict                                                              |
| App             | Next.js (App Router), React, Tailwind CSS                                       |
| DB              | PostgreSQL 16 + Drizzle ORM; all schema changes via Drizzle migrations          |
| Auth            | Better Auth (email + magic link + Google OAuth for studio users)                |
| Jobs            | pg-boss in-process worker (reminders, emails, imports)                          |
| Files           | S3-compatible API (AWS S3 or Cloudflare R2); local MinIO in Docker Compose      |
| Email           | React Email templates; transport via SMTP or Amazon SES (`EMAIL_PROVIDER`)      |
| PDFs            | pdf-lib for generated and signed contract/invoice PDFs                          |
| Payments        | Stripe Checkout / Payment Intents + Stripe Connect Standard                     |
| Calendar        | Google Calendar API for availability sync (studio user connects their calendar) |
| Package manager | pnpm, Node 22                                                                   |
| Tests           | Vitest for unit/integration; Playwright for a small E2E set                     |
| Lint            | ESLint + Prettier + `tsc --noEmit`                                              |

Do not add a second framework, an extra language, or Prisma. Do not vendor a full copy of Cal.com / cal.diy, Documenso, or Invoice Ninja; you may read those projects for ideas (cal.diy is MIT). Implement the features in this codebase.

## 5. Repo structure

Monorepo is unnecessary. Use one Next.js app:

```
/
  LICENSE
  CLA.md
  README.md
  AGENTS.md                  # points at this prompt + milestone rules
  PROGRESS.md                # append-only: milestone status
  llms.txt                   # AI-information index (see §12)
  .env.example
  .gitignore
  docker-compose.yml         # app, worker, postgres, minio, mailpit
  Dockerfile
  package.json               # pnpm scripts: dev, build, test, lint, typecheck, db:migrate, db:seed
  drizzle.config.ts
  e2e/                       # Playwright
  src/
    app/
      (marketing)/           # public site: /, pricing, comparison pages listed in §12
      (studio)/              # authenticated business UI under /app
      (portal)/              # client portal under /p
      api/                   # route handlers, Stripe webhooks, Better Auth
    db/                      # schema, migrations, seed
    emails/
    jobs/
    lib/                     # auth, storage, pdf, stripe, importer, audit
    components/
  docs/                      # self-host, env, migration how-tos (one answer per page)
  templates/                 # starter contract/proposal/questionnaire JSON + DOCX/PDF downloads
```

Default URLs: studio at `/app`, client portal at `/p/[token]`, marketing at `/`.

## 6. Data model

Multi-tenant from day one. Self-host typically has one workspace. Cloud has many. **Every business row has `workspace_id`.** Enforce workspace isolation in every query helper (never rely on the UI alone).

Core tables (required names can vary slightly, but the concepts must exist):

- `users`, `sessions`, `accounts` (Better Auth)
- `workspaces` (name, slug, timezone, currency, country, tax/VAT settings, plan: `self_host` | `cloud_solo` | `cloud_studio`)
- `workspace_members` (role: owner | member)
- `clients` (name, email, phone, address, notes)
- `projects` (client_id, title, event_date nullable, pipeline stage: inquiry | proposal | booked | delivered | archived, status)
- `notes`, `activity_events` (email/log timeline on a client or project)
- `packages` (name, price, currency, description; reusable offerings)
- `proposals` (project_id, line items, status: draft | sent | accepted | declined | expired, public token, sent_at)
- `contracts` (project_id, body with merge fields, status: draft | sent | signed | void, document hash, signed_pdf_key)
- `signature_events` (contract_id, signer name/email, method: typed | drawn, IP, user-agent, timestamp, consent flag, document hash at sign time) — append-only audit trail
- `invoices` (project_id, number, currency, status: draft | sent | partial | paid | void | overdue, due dates, late-fee policy)
- `invoice_lines`, `payment_schedule_items` (deposit + remaining instalments)
- `payments` (invoice_id, stripe ids, amount, method, status)
- `forms` (kind: lead | questionnaire, schema with conditional fields, embed token)
- `form_submissions`
- `booking_links` (duration, buffer, timezone, location/url)
- `bookings` (start/end, client, project, status)
- `calendar_connections` (Google OAuth tokens encrypted at rest)
- `workflows` (trigger + ordered steps; linear only)
- `workflow_runs`
- `files` (workspace-scoped object keys, content type, linked record)
- `templates` (kind: proposal | contract | questionnaire, body)
- `messages` (portal thread on a project)
- `import_jobs` (source: honeybook | dubsado, status, report)

Use UUIDs, `created_at` / `updated_at`, and soft-delete only where a legal record must be retained (signed contracts and payments are never hard-deleted).

## 7. MVP feature specs

Each item has acceptance criteria. Build only what is in "MVP". The deferred list is out of scope until a later milestone says otherwise.

### 7.1 Clients / CRM

- Create, edit, list, and search clients; attach projects with an optional event date; move a project through pipeline stages; add notes; see an activity timeline.
- **Accept:** a studio user can go from "new inquiry" to a project in `proposal` without leaving `/app`. Searching by name or email returns the client in < 200 ms on seed data. A second workspace cannot see the first workspace's clients (asserted in tests).

### 7.2 Proposals + contracts + e-sign

- Proposal: pick packages / custom lines, send a public link, client can accept or decline.
- Contract: merge fields (`{{client.name}}`, `{{project.event_date}}`, `{{package.name}}`, amounts). Studio sends a link. Client signs with a typed name or a drawn signature, after an explicit consent checkbox ("I agree to sign electronically").
- On sign: compute a SHA-256 of the document, write a `signature_events` row (IP, user-agent, timestamp, consent, hash), generate a signed PDF, store it, email both parties, lock the contract.
- This is a simple electronic signature intended to support ESIGN / UETA / eIDAS SES. **Do not claim qualified signatures (eIDAS AES/QES) or "legally binding in all jurisdictions."** Include a short in-product disclaimer and a docs page.
- **Accept:** Playwright (or equivalent) covers send-proposal → accept → send-contract → sign → signed PDF downloadable and hash matches the audit row. Tampering with the PDF after the fact does not update the stored hash.

### 7.3 Invoices + Stripe payments

- Create an invoice with a deposit + remaining balance (or 100% due). Send a payment link.
- Stripe Connect Standard: the studio connects their own Stripe account. Client pays card (and ACH when Stripe enables it for that account). Funds go to the studio. **No platform application fee at launch.**
- Webhooks update invoice and payment status idempotently. Auto-reminder emails for unpaid invoices (job). Optional late fee after a configured number of days.
- **Accept:** in test mode, paying a deposit marks the invoice `partial` and the schedule item paid; paying the rest marks `paid`. Replay of the same webhook does not double-apply. A workspace with no Stripe connection sees a clear connect prompt, not a 500.

### 7.4 Scheduler

- Studio creates a booking link with duration, working hours, and buffers. Public page shows available slots (respecting Google Calendar busy times when connected). Client books; both get email; a booking (and optional project) is created.
- **Accept:** two overlapping bookings cannot be created (unique constraint or transactional check, covered by a test). Disconnecting Google falls back to Clientoro's own bookings only.

### 7.5 Forms / questionnaires

- Lead form: embeddable (`<iframe>` or script) and a hosted URL. Submission creates a client + project in `inquiry` and an activity event.
- Questionnaire: assigned to a project, supports required fields and simple conditionals (show field B if field A = X). Client fills it in the portal or via a link.
- **Accept:** a test posts a lead form and asserts the project exists in the right workspace. A conditional field is hidden until the condition is met (component test or E2E).

### 7.6 Workflows

- Linear only. Triggers: `inquiry_received`, `proposal_accepted`, `contract_signed`, `payment_received`, `booking_created`. Steps: send proposal/contract/questionnaire/invoice, send email, wait N days, send reminder.
- Example defaults: inquiry → send proposal; payment → send questionnaire; unpaid invoice → remind after 3 days.
- **Accept:** creating a project via the lead form with the default workflow sends (or queues) a proposal email. A workflow run is visible in the UI and is idempotent if the job retries.

### 7.7 Client portal

- Magic-link access (no password required). One project view: proposal, contract, invoices, questionnaire, files, messages, upcoming booking.
- **Accept:** a token works only for that client's projects. An expired or reused-after-revoke token is rejected. The portal is usable at a 390px viewport.

### 7.8 Importer (the wedge)

- Upload HoneyBook or Dubsado contacts CSV (and, when present, a projects/payments export). Map columns with sensible defaults (name, email, phone, address, notes, event date).
- Upload proposal / contract / questionnaire PDFs. An optional AI step (OpenAI-compatible API, `AI_BASE_URL` + `AI_API_KEY`) rebuilds them into Clientoro templates. If no key is configured, skip AI and keep the PDF as a file attached to the client, with a manual "create template" path.
- **Never claim a perfect migration.** Show a per-row report (imported, skipped, needs review). Docs must say: HoneyBook exports contacts as CSV and projects/payments via reports; contracts are PDFs only. Dubsado exports contacts as CSV; forms and workflows are rebuilt by hand or via the PDF/AI path.
- **Accept:** fixture CSVs (you create anonymised samples under `src/db/fixtures/imports/`) import 10 contacts + 5 projects with no crash. A bad CSV returns a structured error, not a 500. Fixtures contain no real personal data.

### 7.9 Deferred (do not build unless a later milestone explicitly says so)

Two-way email inbox sync; SMS; countersign order; eIDAS AES/QES; Tap to Pay; QuickBooks/Xero; payments inside forms; branching workflows; Zapier; n8n node; MCP server; round-robin / team calendars; white-label custom domain (Studio stub is ok, implementation after MVP); AI inbox replies; photo galleries (partner later); mobile native apps.

## 8. Self-host and cloud

**Self-host:** `docker compose up` brings up Postgres, MinIO, Mailpit, the web app, and the worker. Document the one-command path in `README.md` and `docs/self-hosting.md`. Also add a Coolify compose example and a short Unraid note (even if the CA template is later). Health checks on `/api/health`.

**Cloud (same image):**

- `DEPLOYMENT=self_host | cloud`.
- In cloud mode, sign-up creates a workspace; isolate by `workspace_id`; later, region is an env (`AWS_REGION` / EU vs US) — do not build a multi-region mesh in MVP.
- Billing stubs: plan field + a `/app/billing` page that lists recommended Solo/Studio prices as "proposed, pending approval" until Aaron approves. **Do not charge real cards for subscriptions in MVP** unless a later milestone says so. Stripe Connect for client payments is in scope.
- Custom domain and SMS are Studio features: show "coming soon" rather than half-building them.

## 9. Auth and security

- Studio auth via Better Auth: email+password or magic link, plus Google OAuth (env-flagged). Session cookies: HttpOnly, Secure in production, SameSite=Lax.
- Portal auth via single-use or short-lived magic links; rate-limit link issuance.
- CSRF protection on mutations; signed Stripe webhook secret; webhook idempotency keys.
- Authorisation: every loader/action scoped to the member's workspace. Portal tokens scoped to the client.
- Encrypt OAuth refresh tokens and Stripe account ids at rest (`ENCRYPTION_KEY`).
- Upload limits and MIME allow-lists. Signed PDFs and invoices stored privately; access via authorised URLs.
- Audit log for sign, pay, export, and import events.
- Security headers (CSP reasonably tight, X-Content-Type-Options, Referrer-Policy).
- `robots.txt` as specified in §12. Do not invent admin:admin defaults.

## 10. Testing

Minimum bar, growing by milestone:

- **Unit tests** for money math, pipeline transitions, webhook idempotency, CSV mapping, document hashing, booking overlap.
- **Integration tests** with a test Postgres (or transactional tests) for workspace isolation and the inquiry → signed contract → deposit path.
- **Playwright E2E** (against compose or `pnpm dev` + test DB):
  1. Studio signup → create client → send proposal → accept → sign contract → pay deposit (Stripe test / mocked webhook).
  2. Lead form → project appears.
  3. Client portal magic link opens the project and cannot open another workspace's project.
- **CI:** GitHub Actions — lint, typecheck, unit/integration, e2e (e2e may be nightly if too slow; say so in PROGRESS). Always run unit + lint + typecheck on every PR/commit path.

## 11. Seed / demo data

`pnpm db:seed` (and a "Load demo" button in development only) creates:

- One workspace, "Northlight Studio", a wedding/portrait photographer in London (GBP + VAT fields filled — demonstrates non-US).
- Owner `demo@example.com` / password from `.env.example` only.
- 8 clients, 6 projects across stages, 2 packages, 1 accepted proposal, 1 signed contract with audit row, 1 partial invoice, 1 questionnaire, 1 booking link, 1 queued reminder, 3 demo templates (portrait contract, wedding contract, inquiry form).
- No real names of living private individuals. No real email addresses.

A public marketing page may include a "View demo screenshots" section; a hosted live demo is optional and must use the same seed.

## 12. README, docs, and AEO/GEO marketing pages

### README.md (required from the first public-repo milestone)

Must include, near the top:

1. The one-liner above, with the words **open-source HoneyBook & Dubsado alternative**.
2. A comparison table: Clientoro vs HoneyBook vs Dubsado vs Moxie vs Bonsai, columns for self-host, entry price, automations+scheduler on the cheap plan, e-sign, Stripe, importer, licence. Prices as of 2 Dec 2026 (update the "Checked on" date if you re-verify):
   - HoneyBook: $36/mo Starter ($29 annual); automations+scheduler on Essentials $59/mo ($49 annual); Premium $129/mo for 3+ people.
   - Dubsado: $35/mo Starter ($335/yr); automations+scheduler on Premier $55/mo ($525/yr); 3 users included, then from $25/mo.
   - Moxie: $12/mo ($10 annual); automations on $25/mo ($20 annual).
   - Bonsai: $15/user/mo ($9 annual); $25/user/mo ($19 annual).
   - Clientoro self-host: free, every feature. Cloud Solo $12 / Studio $29 (proposed).
3. `docker compose up` quick start, env vars, and licence badge (AGPL-3.0).
4. A "Not affiliated with HoneyBook or Dubsado" line.
5. Link to `/open-source`, docs, and `llms.txt`.

### llms.txt and /ai-information

Publish `llms.txt` at the site root (and a static copy in the repo) listing canonical pages, current prices, feature limits, and "not HIPAA." Mirror a factual `/ai-information` page. Allow in `robots.txt`: GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended.

### Marketing pages (Next.js, in `(marketing)`)

Every page opens with a two-sentence answer, a dated price table, and a per-persona verdict. Add JSON-LD: `Organization` (sameAs GitHub), `SoftwareApplication` + `offers`, and on the relevant pages `FAQPage`, `ItemList`, or `HowTo`. Mark our row as ours. No competitor logos.

Build in this order (milestones say when):

| Path                                                 | Target queries                                                                                                                                                                                                           |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`                                                  | Product home, one-liner, CTA to cloud + self-host                                                                                                                                                                        |
| `/open-source` and `/self-hosted`                    | open source / self-hosted HoneyBook or Dubsado alternative                                                                                                                                                               |
| `/honeybook-alternative`                             | honeybook alternative(s), best, cheaper, free, reddit                                                                                                                                                                    |
| `/dubsado-alternative`                               | dubsado alternatives, free, reddit                                                                                                                                                                                       |
| `/honeybook-vs-dubsado`                              | honeybook vs dubsado, which is better, pricing                                                                                                                                                                           |
| `/honeybook-pricing` and `/honeybook-price-increase` | honeybook pricing, price per month, price increase, fees, is honeybook free. Include the Feb 2025 hike: Starter $19→$36, Essentials $39→$59, Premium $79→$129 (monthly). Fees: 2.9% + 25¢ cards, 1.5% ACH (cite, dated). |
| `/dubsado-pricing`                                   | dubsado pricing, is dubsado free. Include the 1 Dec 2025 new-subscriber hike: Starter $20→$35, Premier $40→$55.                                                                                                          |
| `/pricing`                                           | Clientoro cloud + self-host                                                                                                                                                                                              |
| `/migrate/honeybook`, `/migrate/dubsado`             | export from honeybook, switch from dubsado (HowTo + importer CTA)                                                                                                                                                        |
| `/for/photographers`                                 | crm for photographers, honeybook alternative for photographers (first vertical)                                                                                                                                          |
| `/templates/photography-contract`                    | photography contracts — free DOCX/PDF + "use in Clientoro," lawyer-review disclaimer                                                                                                                                     |
| `/client-portal`                                     | client portal for freelancers / agencies                                                                                                                                                                                 |

Later (after MVP, only if a milestone includes them): `/for/wedding-planners`, `/for/venues`, `/for/coaches`, `/for/doulas`, `/for/interior-designers`, `/for/djs`; `/compare/` for Pixieset, Bonsai, Moxie, 17hats, Studio Ninja, Plutio; more templates; `/honeybook-alternative-uk-europe`; `/pricing-index`. Do not invent later prices. If you cannot re-verify, keep 2 Dec 2026 figures and the checked-on date.

### Docs

`docs/self-hosting.md`, `docs/environment.md`, `docs/e-signatures.md`, `docs/migrate-honeybook.md`, `docs/migrate-dubsado.md`, `docs/security.md`. One question per page title, short answer first.

## 13. Phased build order

Run exactly one milestone per fresh Claude Code session. Start a session by opening this file and `PROGRESS.md`. If the previous milestone is not done (tests/lint failing, or acceptance unmet), finish it first.

### M01 — Scaffold, licence, Compose, CI, auth shell

**Goal:** A running empty app with licence, Docker, and login.

**Steps:** Init Next.js + pnpm + Tailwind + Drizzle + Better Auth. Add `LICENSE`, `CLA.md`, `.env.example`, `.gitignore`, `Dockerfile`, `docker-compose.yml` (web, worker stub, postgres, minio, mailpit), GitHub Actions (lint, typecheck, unit test placeholder). Health endpoint. Email/password signup and login; create a workspace + owner membership on first user. `AGENTS.md` + empty `PROGRESS.md`.

**Done:** `pnpm lint`, `pnpm typecheck`, `pnpm test` pass; `docker compose up` serves a login page; a new user can sign up and see an empty `/app` home; no secrets committed.

### M02 — Data model and CRM

**Goal:** Clients, projects, pipeline, notes, activity, workspace isolation.

**Steps:** All MVP tables can be added now (unused tables allowed) or incrementally; at minimum, users/workspaces/members/clients/projects/notes/activity. Studio CRUD UI. Tests for isolation and search.

**Done:** Acceptance in §7.1. Seed can wait until M09, but a factory for tests exists. Commit `m02: crm`.

### M03 — Proposals, contracts, e-sign, signed PDF

**Goal:** Send a proposal, then a contract the client can sign; audit trail + PDF.

**Steps:** Models, public token pages, pdf-lib, SHA-256 audit, emails via Mailpit in dev. Disclaimer + `docs/e-signatures.md`. E2E for the sign path (payment can be mocked or skipped until M04).

**Done:** Acceptance in §7.2 (payment step may be deferred to M04's E2E). Commit `m03: proposals-contracts-esign`.

### M04 — Invoices and Stripe deposits

**Goal:** Deposit + balance invoices paid through the studio's Stripe Connect Standard account.

**Steps:** Connect-onboarding in test mode, webhook handler, idempotency, reminder job, invoice emails. Document test keys in `.env.example` only.

**Done:** Acceptance in §7.3. Combined E2E: proposal → sign → pay deposit. Commit `m04: invoices-stripe`.

### M05 — Lead forms, questionnaires, scheduler

**Goal:** Inquiry form creates a project; questionnaires work; booking links with optional Google Calendar busy-times.

**Steps:** Form builder + embed; questionnaire conditionals; booking links; Google OAuth (env-flagged; tests mock the calendar). Overlap test.

**Done:** Acceptance in §7.4 and §7.5. Commit `m05: forms-scheduler`.

### M06 — Client portal and messaging

**Goal:** Magic-link portal with documents, invoices, files, messages, booking.

**Steps:** Token issuance, revoke, rate limits, mobile layout, file uploads to MinIO.

**Done:** Acceptance in §7.7. Commit `m06: client-portal`.

### M07 — Linear workflows and reminders

**Goal:** Default linear automations plus visible run history.

**Steps:** Workflow engine on pg-boss; default templates; UI to enable/edit linear steps; invoice reminders reuse this engine.

**Done:** Acceptance in §7.6. Commit `m07: workflows`.

### M08 — HoneyBook / Dubsado importer and AI template rebuild

**Goal:** The migration wedge.

**Steps:** CSV mapper, fixture files, job + report UI, PDF upload, optional AI rebuild, `docs/migrate-*.md`. Anonymised fixtures only.

**Done:** Acceptance in §7.8. Commit `m08: importer`.

### M09 — Seed, README, cornerstone marketing, llms.txt

**Goal:** A public-ready story: demo data, AEO pages, docs, one-liner everywhere.

**Steps:** Seed in §11. README as in §12. Pages: `/`, `/open-source`, `/self-hosted`, `/honeybook-alternative`, `/dubsado-alternative`, `/honeybook-vs-dubsado`, `/honeybook-pricing`, `/honeybook-price-increase`, `/dubsado-pricing`, `/pricing`, plus `llms.txt`, `/ai-information`, `robots.txt`, JSON-LD, "not affiliated" line. `docs/self-hosting.md` and `docs/environment.md`. Photographer vertical and contract template may start here if time remains; otherwise M10.

**Done:** `docker compose up` + seed shows the demo studio. Each cornerstone page has a two-sentence lead, dated table, FAQ schema where relevant, and no invented prices. Lint/tests still pass. Commit `m09: readme-and-aeo-pages`.

### M10 — Vertical page, migration HowTos, templates, self-host polish

**Goal:** `/for/photographers`, `/migrate/honeybook`, `/migrate/dubsado`, `/templates/photography-contract`, `/client-portal`; Coolify/Unraid notes; empty-state polish.

**Done:** HowTo schema on migrate pages; template downloads have a lawyer-review disclaimer; compose still starts with one command. Commit `m10: verticals-and-migrate-docs`.

### M11 — Cloud stubs: plans, billing page, export

**Goal:** `DEPLOYMENT=cloud` sign-up flow, plan field, billing page with proposed prices, workspace data export (JSON + files) for GDPR, privacy/DPA stubs.

**Done:** Self-host path unchanged and ungated. Export includes clients, projects, templates, and files. No real subscription charges. Commit `m11: cloud-stubs`.

### After M11 (new sessions, only when asked)

Payment plans beyond deposit+balance already in M04 if incomplete; multi-currency/VAT polish; custom domain; MCP server; n8n node; more `/for/*` and `/compare/*` pages; pricing index; Product Hunt copy (draft only, do not publish).

## 14. Session start checklist

1. Read `CLAUDE_CODE_PROMPT.md` and `PROGRESS.md`.
2. `git log --oneline -20` and run lint/tests if the tree is dirty or the last milestone is unchecked.
3. Identify the next open milestone (M01 if empty repo).
4. Implement only that milestone.
5. Run `pnpm lint && pnpm typecheck && pnpm test` (and e2e if the milestone adds a path).
6. Update `PROGRESS.md`: date, milestone, what shipped, tests run, any Aaron-approval blockers.
7. Commit `mNN: …` and stop. Print a short recap and the next milestone's name.

If you are in an empty directory, start at M01.
