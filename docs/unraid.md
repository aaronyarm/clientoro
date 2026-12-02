# Can I run Clientoro on Unraid?

Short answer: yes, as a Docker Compose stack, but there is no Clientoro template in Unraid's Community Applications yet.

> Untested. The project hasn't run Clientoro on Unraid.

Clientoro is four containers (web, worker, Postgres, Mailpit) defined in `docker-compose.yml`, so you need a way to run a Compose stack. On 2 December 2026, Community Applications listed a plugin for this, Compose Manager Plus; the older Docker Compose Manager plugin is marked deprecated there. A virtual machine with Docker also works.

With a Compose plugin:

1. Put the Clientoro repository (or just `docker-compose.yml`, `Dockerfile` and the source) on your array, for example under `appdata/clientoro`.
2. Copy `.env.example` to `.env` and set the secrets, as in [self-hosting.md](self-hosting.md).
3. Start the stack from the plugin. The app listens on port 3000 (`WEB_PORT` changes it).
4. For access from outside your network, put it behind a reverse proxy with HTTPS and set `APP_URL` to that address.

Keep the Postgres and file storage volumes (`postgres-data`, `storage-data`) on storage that is backed up. A Community Applications template may come later.
