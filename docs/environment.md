# Which environment variables does Clientoro read?

Short answer: on a self-hosted install you must set four values in `.env`: `BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`, `MINIO_ROOT_PASSWORD` and, for online payments, `ENCRYPTION_KEY`. `docker compose` fills in the rest. Every other variable is optional.

Copy `.env.example` to `.env` and replace each `change-me` value. Never commit `.env`. The list below comes from what the code reads; `.env.example` and `docker-compose.yml` match it.

## App

| Variable       | Required                                      | What it does                                                                                                                       |
| -------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `APP_URL`      | Yes (compose default `http://localhost:3000`) | Public URL. Used in links in emails and for auth callbacks. Cookies are Secure when it starts with `https`.                        |
| `DEPLOYMENT`   | No (`self_host`)                              | `self_host` or `cloud`. Cloud lets anyone sign up and get a workspace.                                                             |
| `ALLOW_SIGNUP` | No (`false`)                                  | Self-host only. After the first user signs up, sign-up closes unless this is `true`; each new user then gets a separate workspace. |
| `NODE_ENV`     | Set by the image                              | `production` in Docker.                                                                                                            |

## Auth

| Variable                                   | Required                       | What it does                                                                                                     |
| ------------------------------------------ | ------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`                       | Yes                            | At least 32 random characters (`openssl rand -base64 32`). The app refuses a value that starts with `change-me`. |
| `BETTER_AUTH_URL`                          | Compose sets it from `APP_URL` | Base URL for auth.                                                                                               |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | No                             | Google Calendar free/busy for booking pages. Needs `ENCRYPTION_KEY`.                                             |

## Database

| Variable                       | Required         | What it does                                                                           |
| ------------------------------ | ---------------- | -------------------------------------------------------------------------------------- |
| `POSTGRES_USER`, `POSTGRES_DB` | No (`clientoro`) | Compose builds `DATABASE_URL` from these.                                              |
| `POSTGRES_PASSWORD`            | Yes              | Password for the bundled Postgres.                                                     |
| `DATABASE_URL`                 | Compose sets it  | Set it yourself only when you run the app outside compose or use your own Postgres 16. |

## Files

| Variable                                                  | Required                      | What it does                                                                                                  |
| --------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `STORAGE_DRIVER`                                          | Compose sets `s3`             | `s3` or `local`. Without it, `s3` is used when `S3_ENDPOINT` or `S3_ACCESS_KEY_ID` is set, otherwise `local`. |
| `MINIO_ROOT_USER`                                         | No (`clientoro`)              | MinIO user; compose passes it as `S3_ACCESS_KEY_ID`.                                                          |
| `MINIO_ROOT_PASSWORD`                                     | Yes                           | MinIO password, 8 characters or more; compose passes it as `S3_SECRET_ACCESS_KEY`.                            |
| `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Compose sets them             | Set them yourself to use another S3-compatible service instead of the bundled MinIO.                          |
| `S3_REGION`, `S3_BUCKET`                                  | No (`us-east-1`, `clientoro`) | Region and bucket.                                                                                            |
| `STORAGE_DIR`                                             | No                            | Folder for `local` storage (default `data/storage`). Development only.                                        |

## Email

| Variable                       | Required            | What it does                                                                                                                                         |
| ------------------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EMAIL_PROVIDER`               | No (compose `smtp`) | `smtp`, `ses` or `log` (prints emails instead of sending; development only).                                                                         |
| `SMTP_URL`                     | With `smtp`         | Compose points it at Mailpit (`smtp://mailpit:1025`), which catches mail at http://localhost:8025. Set a real provider for clients to receive email. |
| `SES_REGION` (or `AWS_REGION`) | With `ses`          | Amazon SES region. Credentials come from the usual AWS environment.                                                                                  |
| `EMAIL_FROM`                   | No                  | Sender, for example `Northlight Studio <hello@example.com>`.                                                                                         |

## Payments

| Variable          | Required            | What it does                                                                                                                                                                                                               |
| ----------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ENCRYPTION_KEY`  | For online payments | 32 bytes as hex or base64 (`openssl rand -hex 32`). Encrypts each studio's Stripe key and calendar tokens. Without it, invoices work but clients can't pay online. Keep it safe: losing it means studios reconnect Stripe. |
| `STRIPE_API_BASE` | No                  | Tests only: points the Stripe client at a local stand-in. Never set it in production.                                                                                                                                      |

## AI (optional)

| Variable                                | Required           | What it does                                                                                                                                                                                 |
| --------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | All three, or none | Any OpenAI-compatible API, used only to rebuild imported PDFs into templates. With any of them missing, the AI step is hidden. The key is server-wide: every studio on the instance uses it. |

## Demo data (optional)

| Variable        | Required     | What it does                                                                                                                                                                                     |
| --------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DEMO_PASSWORD` | For the seed | Password for `demo@example.com`, at least 12 characters. Read only by `pnpm db:seed` and `docker compose run --rm web seed`. See [self-hosting](self-hosting.md#how-do-i-try-it-with-demo-data). |
