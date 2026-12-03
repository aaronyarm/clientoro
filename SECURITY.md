# Security

## Reporting a problem

Please don't open a public issue. Report it privately through GitHub: [report a vulnerability](https://github.com/aaronyarm/clientoro/security/advisories/new).

Include what you found, how to reproduce it, and what someone could do with it. You'll get a reply within a few days, and credit in the fix if you want it.

## Supported versions

Clientoro is early and has no releases yet. Fixes go to the `main` branch; self-hosters update with `git pull` and a rebuild (see [docs/self-hosting.md](docs/self-hosting.md#how-do-i-update)).

## What's in scope

The app in this repository: the studio, the client portal and public pages, the worker, the Docker image and compose files. Problems in a third-party service (Stripe, Google, an email provider) should go to that service.
