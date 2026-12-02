# How do I self-host Clientoro?

Short answer: on a server with Docker and Compose, copy `.env.example` to `.env`, set the secrets, and run `docker compose up -d`. That starts Postgres 16, Mailpit (a test inbox), the web app and the background worker. Files are kept on a Docker volume. Open the app, sign up, and the first account owns the studio.

Self-hosting is free and includes every feature. You are responsible for updates, backups and email delivery.

> Status: the `compose-smoke` CI job builds the image and runs `docker compose up` on every push, then checks the health endpoint, the login page and that files can be written. Backups, updates and real email have not been tested by the project yet. Report problems as issues.

## What do I need?

- A Linux server (or any machine) with Docker Engine and the Compose plugin.
- A domain name and a reverse proxy with HTTPS (Caddy, Traefik, nginx) if clients will reach it from the internet. Clients open proposals, contracts and invoices from email links, so the app must be reachable at `APP_URL`.
- An email provider (SMTP or Amazon SES) so clients get those emails. Mailpit only catches mail for testing.
- For online payments, a Stripe account in a country where Stripe operates. Each studio pastes its own key in Settings.

## How do I install it?

```sh
git clone https://github.com/aaronyarm/clientoro
cd clientoro
cp .env.example .env
```

Edit `.env`:

- `BETTER_AUTH_SECRET`: `openssl rand -base64 32`
- `ENCRYPTION_KEY`: `openssl rand -hex 32` (needed for online payments and Google Calendar)
- `POSTGRES_PASSWORD`: a long random value
- `APP_URL`: the public URL, for example `https://studio.example.com`

Then:

```sh
docker compose up -d
docker compose ps        # web should become "healthy"
```

The web container applies database migrations on every start. Open `APP_URL` (http://localhost:3000 by default), create your account, and sign-up closes behind you unless `ALLOW_SIGNUP=true`.

All variables are described in [environment.md](environment.md).

## How do I send real email?

Set `EMAIL_PROVIDER=smtp` and `SMTP_URL=smtp://user:password@smtp.example.com:587`, or `EMAIL_PROVIDER=ses` with `SES_REGION` and AWS credentials. Set `EMAIL_FROM` to an address your provider lets you send from. Restart with `docker compose up -d`.

## How do I try it with demo data?

Use a throwaway instance (a fresh database), not the one you will use for real work:

1. Set `DEMO_PASSWORD` in `.env` to 12 characters or more (not starting with `change-me`).
2. Run `docker compose run --rm web seed`.
3. Sign in as `demo@example.com` with that password.

The seed creates "Northlight Studio", a London photographer with 8 invented clients, 6 projects, an accepted proposal, a signed contract, a part-paid invoice, a questionnaire, a booking link and a queued reminder. The seed itself sends no email, but the queued reminder is real: about three days later the worker emails it to the demo client's `@example.com` address through your configured mail (Mailpit by default). Turn off "Remind about unpaid invoices" in Workflows if you don't want that. If any step fails, nothing is kept and you can run it again; once it succeeds, running it again changes nothing. It refuses to run when `DEPLOYMENT=cloud`.

Why throwaway: the demo owner becomes the instance's first user, so self-host sign-up closes (unless `ALLOW_SIGNUP=true`). The demo's signed contract is a protected legal record, so the demo workspace can't simply be deleted later.

In development, `pnpm db:seed` does the same against the `DATABASE_URL` in `.env`.

## How do I back it up?

Back up both the database and the files. These commands have not been tested by the project yet; check a restore before you rely on them:

```sh
docker compose exec -T postgres pg_dump -U clientoro clientoro > clientoro-$(date +%F).sql
docker compose cp web:/app/data/storage ./storage-backup-$(date +%F)
```

Keep `.env` safe too. Without the same `ENCRYPTION_KEY`, stored Stripe keys can't be read and studios must reconnect.

## Where are files stored?

Signed contract PDFs, files shared in the client portal and imported PDFs are kept on the `storage-data` volume, which the web and worker containers share. To use AWS S3, Cloudflare R2 or another S3-compatible service instead, set `STORAGE_DRIVER=s3` and the `S3_*` variables in `.env` ([environment.md](environment.md)). Clientoro creates the bucket if it doesn't exist. Files already on the volume are not moved for you.

Earlier versions bundled MinIO. Its free Docker image was removed from Docker Hub, so the compose file no longer includes it.

## How do I update?

```sh
git pull
docker compose build
docker compose up -d
```

Migrations run when the web container starts. Back up first.

## Where is the health check?

`GET /api/health` returns 200 when the app and database are up. The image's Docker health check uses it.

## Coolify and Unraid

Untested notes: [Coolify](coolify.md) (a compose file for Coolify's Docker Compose build pack) and [Unraid](unraid.md).

## Exporting a studio

The owner can download all studio data from Settings. See [export.md](export.md).
