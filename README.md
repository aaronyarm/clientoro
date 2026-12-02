# Clientoro

**Open-source HoneyBook & Dubsado alternative.** Inquiries, proposals, contracts with e-sign, invoices and Stripe payments, scheduling and a client portal. Self-host free or use our cloud.

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)

> Status: early development. Sign-up, login, the CRM (inquiries, clients, a project pipeline, notes and an activity timeline), packages, proposals your clients accept online, contracts they sign online with a signed PDF and audit trail, invoices with a deposit and balance that clients pay online to the studio's own Stripe account, embeddable inquiry forms, questionnaires with conditional questions, and booking links work today. The client features arrive milestone by milestone; see [PROGRESS.md](PROGRESS.md).

## Quick start (self-host)

You need Docker with Compose.

```sh
cp .env.example .env
# Edit .env: set BETTER_AUTH_SECRET (openssl rand -base64 32), POSTGRES_PASSWORD and MINIO_ROOT_PASSWORD
docker compose up
```

Open http://localhost:3000 and create the first account. That account owns the studio, and sign-up then closes unless you set `ALLOW_SIGNUP=true`.

Test emails go to Mailpit at http://localhost:8025.

## Develop

```sh
pnpm install
pnpm dev          # needs DATABASE_URL and BETTER_AUTH_SECRET in .env
pnpm test         # runs against an in-memory Postgres, no Docker needed
pnpm lint && pnpm typecheck
```

## Licence

[AGPL-3.0](LICENSE). Contributions need a signed [CLA](CLA.md).

Clientoro is not affiliated with HoneyBook or Dubsado. Product names belong to their owners.
