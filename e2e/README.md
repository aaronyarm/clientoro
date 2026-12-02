# End-to-end tests

Playwright drives a running app. CI starts Postgres, migrates, builds and starts the app, then runs `pnpm e2e`.

Locally without Docker:

1. Start a Postgres-compatible server (for example `npx pglite-server -p 55432` from `@electric-sql/pglite-socket`).
2. `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55432/postgres?sslmode=disable node scripts/migrate.mjs`
3. `pnpm build`, then start the app on port 3311 with `ALLOW_SIGNUP=true EMAIL_PROVIDER=log STORAGE_DRIVER=local STRIPE_API_BASE=http://127.0.0.1:12111`, a throwaway `BETTER_AUTH_SECRET` and `ENCRYPTION_KEY` (`openssl rand -hex 32`), and `APP_URL=http://localhost:3311`.
4. `PW_CHANNEL=chrome pnpm e2e` (uses your installed Chrome) or `pnpm exec playwright install chromium` once, then `pnpm e2e`.

Screenshots from every run are written to `test-results/screens/` for a desktop (1440px) and a mobile (390px) viewport.

Payments use `e2e/fake-stripe.mjs`, a small local stand-in for the Stripe API that Playwright starts on port 12111. The app reaches it only through `STRIPE_API_BASE`. Its "pay" page sends a properly signed `checkout.session.completed` webhook to the studio's webhook URL, so the real verification and idempotency code runs. No Stripe account or network access is needed.

`e2e/forms-scheduler.spec.ts` covers M05: a lead form with a conditional question (hosted and inside an iframe), a questionnaire, and a booking. It needs nothing beyond the running app.

`e2e/portal.spec.ts` covers M06: a portal link from the client page, documents (a draft stays hidden), a near-10 MB upload with a Hebrew name, messages and files both ways, another client's project refused, and a revoked link refused.

`e2e/workflows.spec.ts` covers M07: the default inquiry workflow turned on with a package, a lead form reply, one worker tick (`node dist/worker.mjs --once`, so run `pnpm build` first and keep `DATABASE_URL` set), the proposal and the run on the project page, and a second tick that sends nothing new. The spec retries the worker a few times because the local PGlite server resets the worker's connection (`read ECONNRESET`) while the app is connected. Raising its connection limit (`-m 100`) doesn't change this. Real Postgres hasn't been tried here.

`e2e/import.spec.ts` covers M08: a broken CSV refused with a message, the invented HoneyBook-style fixtures (`src/db/fixtures/imports/`) imported as 10 contacts and 5 projects with the per-row report, and a contract PDF (made in the test with pdf-lib) kept on a client and turned into a contract template without AI. No AI service is called.
