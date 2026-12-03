# Contributing to Clientoro

Thanks for helping. Bug reports, fixes, docs and translations of the docs are all welcome.

## Before you start

- For anything bigger than a small fix, open an issue first so we can agree on the approach.
- Every contribution needs the [Contributor Licence Agreement](CLA.md). Tick the box in the pull request template to agree to it.
- Security problems go through [SECURITY.md](SECURITY.md), not public issues.

## Set up

You need Node 22 and pnpm 12. Tests run against an in-memory Postgres (PGlite), so you don't need Docker for them.

```sh
pnpm install
pnpm test
pnpm lint && pnpm typecheck
```

To run the app you need a Postgres 16 database: set `DATABASE_URL` and `BETTER_AUTH_SECRET` in `.env`, then `pnpm db:migrate` and `pnpm dev`. End-to-end tests are described in [e2e/README.md](e2e/README.md).

## How the code is organised

[CLAUDE.md](CLAUDE.md) maps the folders and lists the conventions. The short version:

- Every business table has a `workspace_id`, and every query is scoped by it. Server actions never take a workspace id from the browser.
- Data functions take `db` (and storage, mailer or payment gateway) as arguments, so tests run them on PGlite. No test-only branches in app code.
- Schema changes go through a new Drizzle migration. Never edit one that has been applied.
- Signed contracts, signature records, payments and sent invoices are protected by database triggers. Don't work around them.
- Money is stored in minor units with a currency code.

## Pull requests

- Keep each pull request to one change, with tests.
- Run `pnpm lint && pnpm typecheck && pnpm test` before you push. CI also runs the end-to-end tests and a `docker compose` smoke test.
- Write copy in plain, short sentences. Use invented names in tests and screenshots, never real people or clients.
