# Progress

Append-only. One entry per milestone session.

## M01 — Scaffold, licence, Compose, CI, auth shell

- Date: 2026-12-02
- Status: done locally, except the `docker compose up` check (see below)

Shipped:

- Next.js 16 (App Router, Cache Components), Tailwind 4, Drizzle, Better Auth with email + password.
- Schema and first migration: `users`, `sessions`, `accounts`, `verifications`, `workspaces`, `workspace_members` (UUID ids).
- The first sign-up creates a workspace and an owner membership.
- `/` (placeholder home with the one-liner), `/login`, `/signup`, `/app` (empty studio home), `/api/health` (checks the DB), and a proxy that redirects `/app` to `/login` without a session cookie.
- Security headers, HttpOnly + SameSite=Lax cookies (Secure when `APP_URL` is https).
- `LICENSE` (AGPL-3.0 full text), `CLA.md`, `.env.example`, `Dockerfile`, `docker-compose.yml` (web, worker stub, postgres 16, minio, mailpit), `docker/entrypoint.sh` (runs migrations, then starts the web server).
- GitHub Actions: `ci.yml` (lint, typecheck, test, build, plus a compose smoke test) and `security.yml` (shared security baseline). gitleaks pre-commit hook.

Tests run:

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (9 tests: sign-up creates workspace + owner, sign-in, self-host sign-up closes after the first user, ALLOW_SIGNUP gives separate workspaces, cloud sign-ups never share a workspace, slug helpers) all pass. `pnpm build` passes.
- Manual smoke test of the production build (`next start`) against a PGlite Postgres server: `scripts/migrate.mjs` applied migrations (and was a no-op on a second run); health returned ok; `/app` without a session returned 307 to `/login`; HTTP sign-up returned 200 and `/app` showed the new studio; a second sign-up returned 403; sign-in returned 200; security headers present.

Not verified:

- `docker compose up` was not run: Docker is not installed on the development machine. The `compose-smoke` CI job builds the image and checks `/api/health` and `/login`, but CI only runs once the GitHub repo exists.

Decisions made in this milestone:

- Self-host sign-up closes after the first user unless `ALLOW_SIGNUP=true`; each extra user then gets a separate workspace. Nobody is ever added to an existing workspace without an invite (invites come later).
- Magic link and Google OAuth are deferred to later milestones (the prompt lists them for studio auth; M01 needs only email + password).
- Strict Content-Security-Policy deferred until pages embed Stripe and forms; other security headers are on.

Waiting for owner approval (stubs in use):

- Name "Clientoro" and domain (nothing bought; no trademark search yet).
- Licence AGPL-3.0 + CLA (files added; easy to change before the first public push, hard after).
- Cloud prices, payments model, owning entity: not used in code yet.
- Before the repo goes public:
  - git author name and email in commit history (currently the owner's personal identity);
  - `CLAUDE_CODE_PROMPT.md` names the owner by first name;
  - `.github/workflows/security.yml` calls `aaronyarm/security-baseline`, which links the repo to a personal account and must itself be public for a public caller.

Next: M02 — Data model and CRM.
