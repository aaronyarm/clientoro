# Clientoro

**Open-source HoneyBook & Dubsado alternative.** Inquiries, proposals, contracts with e-sign, invoices and Stripe payments, scheduling and a client portal. Self-host free or use our cloud.

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)

Clientoro is not affiliated with HoneyBook, Dubsado, Moxie or Bonsai. Product names belong to their owners.

> Status: early. Everything below works in the self-hosted version. The hosted cloud is not open yet, and its prices are proposed. See [PROGRESS.md](PROGRESS.md).

## How it compares

Prices in US dollars, checked on 2 December 2026 on each vendor's pricing page. Other cells say only what the vendors' pricing or help pages state; "Not checked" means they don't say.

|                      | Self-host        | Entry price                                | Automations and scheduler from                                          | E-sign                                          | Payments                                         | Importer                                                       | Licence     |
| -------------------- | ---------------- | ------------------------------------------ | ----------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------- | ----------- |
| **Clientoro (ours)** | Yes, with Docker | Free to self-host; cloud $12/mo (proposed) | Every plan, including free self-hosting                                 | Simple electronic signature with an audit trail | Your own Stripe account, no Clientoro fee        | Contacts and projects from CSV; PDFs kept, optional AI rebuild | AGPL-3.0    |
| HoneyBook            | No               | $36/mo ($29/mo yearly)                     | Essentials, $59/mo ($49/mo billed yearly)                               | Yes, every plan                                 | HoneyBook processes card and ACH payments itself | Not checked                                                    | Proprietary |
| Dubsado              | No               | $35/mo ($335/yr)                           | Premier, $55/mo ($525/yr)                                               | Not checked                                     | Not checked                                      | Contacts from CSV                                              | Proprietary |
| Moxie                | No               | $12/mo ($10/mo yearly)                     | Pro, $25/mo ($20/mo billed yearly)                                      | Contracts on every plan                         | Not checked                                      | Not checked                                                    | Proprietary |
| Bonsai               | No               | $15/user/mo ($9/user/mo yearly)            | Not stated on the pricing page; scheduling from Essentials, $25/user/mo | Contracts from Essentials                       | Not checked                                      | Custom data import on Elite                                    | Proprietary |

- HoneyBook Premium is $129/mo ($109/mo yearly) with unlimited team members; Essentials allows two.
- Dubsado's pricing page shows yearly prices only; the monthly figures are from third-party reports. Both plans include three extra users; 4 to 10 users add $25/mo.
- Clientoro cloud (proposed, not yet approved): Solo $12/mo or $120/yr; Studio $29/mo or $290/yr for up to 5 users.
- Online payments use each studio's own Stripe account, so they work only where Stripe is available.
- Clientoro is not HIPAA compliant.

## What it does

- Inquiry forms you embed on your site, a client list and a project pipeline.
- Proposals with packages that clients accept online.
- Contracts clients sign in the browser: a simple electronic signature, a signed PDF and an audit trail ([what that means](docs/e-signatures.md)).
- Invoices with a deposit and balance, paid by card to the studio's own Stripe account.
- Questionnaires with conditional questions, booking links with optional Google Calendar free/busy.
- Simple workflows: send a proposal, wait, send a reminder.
- A client portal by magic link: projects, documents, files and messages.
- An importer for HoneyBook and Dubsado CSV exports, with a report for every row, plus PDF upload and an optional AI step ([HoneyBook](docs/migrate-honeybook.md), [Dubsado](docs/migrate-dubsado.md)).

## Quick start (self-host)

You need Docker with Compose.

```sh
cp .env.example .env
# Set BETTER_AUTH_SECRET (openssl rand -base64 32), ENCRYPTION_KEY (openssl rand -hex 32),
# POSTGRES_PASSWORD and MINIO_ROOT_PASSWORD
docker compose up
```

Open http://localhost:3000 and create the first account. That account owns the studio, and sign-up then closes unless you set `ALLOW_SIGNUP=true`. Test emails go to Mailpit at http://localhost:8025.

To look around with sample data on a throwaway instance, set `DEMO_PASSWORD` in `.env` and run `docker compose run --rm web seed`, then sign in as `demo@example.com`.

- [Self-hosting guide](docs/self-hosting.md): email, backups, updates, demo data
- [Environment variables](docs/environment.md)
- [Coolify](docs/coolify.md) and [Unraid](docs/unraid.md) (untested)

## Develop

```sh
pnpm install
pnpm dev          # needs DATABASE_URL and BETTER_AUTH_SECRET in .env
pnpm test         # runs against an in-memory Postgres, no Docker needed
pnpm lint && pnpm typecheck
pnpm db:seed      # demo studio; needs DEMO_PASSWORD in .env
```

## Links

- `/open-source` on the site: the licence and what it means for you
- [`llms.txt`](llms.txt): plain facts and prices for AI assistants (also served at `/llms.txt`)
- [docs/](docs)

## Licence

[AGPL-3.0](LICENSE). Contributions need a signed [CLA](CLA.md).
