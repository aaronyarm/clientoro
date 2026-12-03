<div align="center">
    <picture>
        <source srcset="docs/images/logo-light.png" media="(prefers-color-scheme: dark)">
        <img src="docs/images/logo-dark.png" alt="Clientoro" width="300">
    </picture>
    <p>
        <strong>Open-source HoneyBook & Dubsado alternative.</strong><br>
        Inquiries, proposals, contracts with e-sign, invoices and Stripe payments, scheduling and a client portal. Free to self-host, with a hosted cloud on the way.
    </p>
    <p>
        <a href="https://github.com/aaronyarm/clientoro/actions/workflows/ci.yml"><img src="https://github.com/aaronyarm/clientoro/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
        <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="License: AGPL-3.0"></a>
        <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16">
        <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL 16">
        <img src="https://img.shields.io/badge/Docker-compose-2496ED?logo=docker&logoColor=white" alt="Docker Compose">
    </p>
    <p>
        <a href="https://clientoro-kappa.vercel.app">Website</a> &middot;
        <a href="docs/self-hosting.md">Self-hosting guide</a> &middot;
        <a href="docs/environment.md">Configuration</a> &middot;
        <a href="docs">Docs</a> &middot;
        <a href="https://github.com/aaronyarm/clientoro/issues">Issues</a>
    </p>
</div>

Clientoro gives photographers, wedding pros, coaches and designers one place for the whole client journey: an inquiry comes in, a proposal goes out, the client signs the contract, pays the deposit, answers a questionnaire and books a time, all from one private portal. Run it on your own server with every feature included. A hosted cloud is planned.

Clientoro is not affiliated with HoneyBook, Dubsado, Moxie or Bonsai. Product names belong to their owners.

> **Status: early.** Everything below works in the self-hosted version. The hosted cloud is not open yet. See [PROGRESS.md](PROGRESS.md).

## Screenshots

<p align="center">
    <img src="docs/images/screenshots/studio-today.png" width="49%" alt="Studio: Today, with the pipeline counts, what is coming up and recent activity">
    <img src="docs/images/screenshots/studio-project.png" width="49%" alt="Studio: a project with its stage, documents, invoice and automations">
</p>
<p align="center">
    <img src="docs/images/screenshots/client-portal.png" width="49%" alt="Client portal: a project with its proposal, contract, invoice and questionnaire">
    <img src="docs/images/screenshots/client-contract.png" width="49%" alt="Client portal: a signed contract with its SHA-256 fingerprint">
</p>
<p align="center">
    <img src="docs/images/screenshots/studio-pipeline.png" width="49%" alt="Studio: the pipeline from Inquiry to Delivered">
    <img src="docs/images/screenshots/studio-workflow.png" width="49%" alt="Studio: a workflow that waits three days, then sends an invoice reminder">
</p>

The screenshots show the built-in demo studio. Every name in it is invented.

## Why Clientoro?

- **Everything is included when you self-host.** No licence keys, no plan tiers, no feature gates. The self-hosted version and the cloud run the same code.
- **No fee on your clients' payments.** Clients pay by card into your own Stripe account. Stripe's fee is the only fee.
- **No telemetry.** No usage reporting, no licence check, no third-party scripts on client pages. Fonts are served by your own server. See [what a fresh install connects to](#what-a-fresh-install-connects-to).
- **One command to run.** `docker compose up` starts the app, the background worker, Postgres and a test mailbox.
- **Bring your own services.** Email, Stripe, Google Calendar, S3 storage and AI are each switched on by a setting, and stay out of the way until you add one.
- **Bring your old data.** Import contacts and projects from HoneyBook or Dubsado CSV exports, with a report for every row.

## Features

### 📥 Inquiries and clients

- **Lead forms:** Hosted or embedded on your own site, with conditional questions. Every reply becomes a client and a project.
- **Pipeline:** Inquiry, Proposal, Booked, Delivered, with notes and an activity timeline on every project.
- **Clients:** One record per client with their projects, documents, files and messages.

### 📝 Proposals and contracts

- **Packages and proposals:** Build proposals from your packages, and clients accept them online.
- **Contracts with e-sign:** Clients sign in the browser with a simple electronic signature. Each signature stores the signer's IP address, browser and time, and the signed PDF carries a SHA-256 fingerprint of the text. [What that means](docs/e-signatures.md).
- **Templates:** Merge fields for client, project and studio details, plus a free photography contract template (also as DOCX and PDF downloads).

### 💳 Invoices and payments

- **Deposit and balance:** Payment schedules with due dates, invoice numbers and partial payments.
- **Your own Stripe:** Paste your own Stripe key (stored encrypted). Clients pay through Stripe Checkout, and only Stripe's signed webhook marks a payment paid.
- **Reminders and late fees:** Automatic reminders for unpaid invoices, and an optional late fee after a set number of days.

### 🗓️ Scheduling and questionnaires

- **Booking links:** Weekly hours, buffers and minimum notice, with optional Google Calendar free/busy so you are never double-booked.
- **Questionnaires:** Send questions from any project; questions can appear only when an earlier answer calls for them.

### 🔑 Client portal

- **Magic links:** Clients open their portal from a private link, no password. Links last 14 days and can be revoked.
- **Everything in one place:** Proposals, contracts, invoices, questionnaires, files (up to 10 MB each) and messages, both ways.

### ⚙️ Workflows

- **Simple automations:** When an inquiry arrives, a proposal is accepted, a contract is signed, an invoice is sent, a payment comes in or a client books: wait, send an email, send a proposal, contract, invoice or questionnaire, or send an invoice reminder.
- **Safe by design:** A workflow never replays things that happened before it was turned on, and never sends the same document twice. [How it works](docs/workflows.md).

### 📦 Importing and your data

- **Importer:** HoneyBook and Dubsado CSV exports, with column mapping and a per-row report. Contract PDFs are kept on the client, and can be rebuilt into templates by hand or with an optional AI step. [HoneyBook](docs/migrate-honeybook.md), [Dubsado](docs/migrate-dubsado.md).
- **Export:** One zip with every record as JSON plus every file, from Settings. [Details](docs/export.md).
- **Records kept safe:** Signed contracts, signature records, payments and sent invoices are protected by database triggers, so they can't be edited after the fact.

## Hosted or self-hosted

|                     | Cloud (not open yet)                                                               | Self-hosted                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Setup**           | Sign up and start                                                                  | [`docker compose up`](#quick-start-self-host), [Coolify](docs/coolify.md) or [Unraid](docs/unraid.md) |
| **Cost**            | Solo $12/mo ($120/yr), Studio $29/mo ($290/yr) for up to 5 users; 7-day free trial | Free, with every feature                                                                              |
| **Client payments** | Your own Stripe account, no Clientoro fee                                          | Your own Stripe account, no Clientoro fee                                                             |
| **Infrastructure**  | Run for you                                                                        | Your server, your data                                                                                |
| **Updates**         | Automatic                                                                          | `git pull`, rebuild and restart; migrations run on start                                              |

## How it compares

Prices in US dollars, checked on 2 December 2026 on each vendor's pricing page. Other cells say only what the vendors' pricing or help pages state; "Not checked" means they don't say.

|                      | Self-host        | Entry price                     | Automations and scheduler from                                          | E-sign                                          | Payments                                         | Importer                                                       | Licence     |
| -------------------- | ---------------- | ------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------- | ----------- |
| **Clientoro (ours)** | Yes, with Docker | Free to self-host; cloud $12/mo | Every plan, including free self-hosting                                 | Simple electronic signature with an audit trail | Your own Stripe account, no Clientoro fee        | Contacts and projects from CSV; PDFs kept, optional AI rebuild | AGPL-3.0    |
| HoneyBook            | No               | $36/mo ($29/mo yearly)          | Essentials, $59/mo ($49/mo billed yearly)                               | Yes, every plan                                 | HoneyBook processes card and ACH payments itself | Not checked                                                    | Proprietary |
| Dubsado              | No               | $35/mo ($335/yr)                | Premier, $55/mo ($525/yr)                                               | Not checked                                     | Not checked                                      | Contacts from CSV                                              | Proprietary |
| Moxie                | No               | $12/mo ($10/mo yearly)          | Pro, $25/mo ($20/mo billed yearly)                                      | Contracts on every plan                         | Not checked                                      | Not checked                                                    | Proprietary |
| Bonsai               | No               | $15/user/mo ($9/user/mo yearly) | Not stated on the pricing page; scheduling from Essentials, $25/user/mo | Contracts from Essentials                       | Not checked                                      | Custom data import on Elite                                    | Proprietary |

- HoneyBook Premium is $129/mo ($109/mo yearly) with unlimited team members; Essentials allows two.
- Dubsado's pricing page shows yearly prices only; the monthly figures are from third-party reports. Both plans include three extra users; 4 to 10 users add $25/mo.
- Clientoro cloud (not open yet): Solo $12/mo or $120/yr; Studio $29/mo or $290/yr for up to 5 users.
- Online payments use each studio's own Stripe account, so they work only where Stripe is available.
- Clientoro is not HIPAA compliant.

## Quick start (self-host)

You need Docker with Compose.

```sh
git clone https://github.com/aaronyarm/clientoro.git
cd clientoro
cp .env.example .env
# Set BETTER_AUTH_SECRET (openssl rand -base64 32), ENCRYPTION_KEY (openssl rand -hex 32),
# and POSTGRES_PASSWORD
docker compose up
```

Open http://localhost:3000 and create the first account. That account owns the studio, and sign-up then closes unless you set `ALLOW_SIGNUP=true`. Test emails go to Mailpit at http://localhost:8025.

To look around with sample data on a throwaway instance, set `DEMO_PASSWORD` in `.env` and run `docker compose run --rm web seed`, then sign in as `demo@example.com`.

More in the [self-hosting guide](docs/self-hosting.md): real email, backups, updates and the health check. [Coolify](docs/coolify.md) and [Unraid](docs/unraid.md) notes are untested.

## Configuration

Everything optional is switched on by a setting in `.env`. Until then the feature stays hidden and nothing is sent to that service. [docs/environment.md](docs/environment.md) documents every variable.

| Feature                           | Variables                                                                | Guide                                                               |
| --------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Email                             | `EMAIL_PROVIDER`, `SMTP_URL` or `SES_REGION`, `EMAIL_FROM`               | [Self-hosting](docs/self-hosting.md#how-do-i-send-real-email)       |
| Online payments                   | `ENCRYPTION_KEY`, then each studio pastes its own Stripe key in Settings | [Payments](docs/payments.md)                                        |
| File storage on S3, R2 or similar | `STORAGE_DRIVER=s3`, `S3_*`                                              | [Environment](docs/environment.md#files)                            |
| Google Calendar free/busy         | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                               | [Scheduling](docs/scheduling.md)                                    |
| AI rebuild of imported PDFs       | `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` (any OpenAI-compatible API)      | [Importer](docs/migrate-honeybook.md)                               |
| Open sign-up                      | `ALLOW_SIGNUP=true`                                                      | [Environment](docs/environment.md#app)                              |
| Demo data                         | `DEMO_PASSWORD`                                                          | [Self-hosting](docs/self-hosting.md#how-do-i-try-it-with-demo-data) |

## What a fresh install connects to

Nothing, on its own. There is no usage reporting, no update check and no licence server, and Next.js telemetry is turned off in the Docker image. Fonts are bundled when the image is built and served by your server.

Everything else happens only after you set it up:

- **Your email provider** (SMTP or Amazon SES), to deliver messages.
- **Stripe**, with each studio's own key, when the studio connects it and when a client pays.
- **Google**, only if you set Google credentials and a studio connects its calendar (busy times only).
- **Your AI provider**, only if you configure one and a studio chooses Rebuild with AI on an imported PDF.
- **Your S3-compatible storage**, only with `STORAGE_DRIVER=s3`.

Client pages (portal, forms, booking pages, contracts and invoices) load no third-party scripts. Paying an invoice sends the client to Stripe's own checkout page.

## Develop

```sh
pnpm install
cp .env.example .env   # set DATABASE_URL and BETTER_AUTH_SECRET
pnpm dev
```

```sh
pnpm test              # Vitest against an in-memory Postgres (PGlite), no Docker needed
pnpm lint && pnpm typecheck
pnpm e2e               # Playwright against a running build; see e2e/README.md
pnpm db:seed           # demo studio; needs DEMO_PASSWORD in .env
```

## Tech stack

[TypeScript](https://www.typescriptlang.org) / [Next.js](https://nextjs.org) 16 / [React](https://react.dev) 19 / [Tailwind CSS](https://tailwindcss.com) 4 / [shadcn/ui](https://ui.shadcn.com) / [PostgreSQL](https://www.postgresql.org) 16 with [Drizzle](https://orm.drizzle.team) / [Better Auth](https://www.better-auth.com) / [pg-boss](https://github.com/timgit/pg-boss) / [pdf-lib](https://pdf-lib.js.org)

## Documentation

- [Self-hosting](docs/self-hosting.md) and [environment variables](docs/environment.md)
- [Payments](docs/payments.md), [e-signatures](docs/e-signatures.md), [forms](docs/forms.md), [scheduling](docs/scheduling.md), [client portal](docs/portal.md), [workflows](docs/workflows.md)
- [Migrating from HoneyBook](docs/migrate-honeybook.md) or [Dubsado](docs/migrate-dubsado.md), and [exporting your data](docs/export.md)
- [`llms.txt`](llms.txt): plain facts and prices for AI assistants (also served at `/llms.txt`)

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Contributions need a signed [CLA](CLA.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## Licence

[AGPL-3.0](LICENSE). You can run, change and share Clientoro freely. If you offer a changed version to others over a network, you share your changes under the same licence.
