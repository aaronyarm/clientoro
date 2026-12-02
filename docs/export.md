# How do I export a studio's data?

Short answer: as the studio owner, open Settings, then Export your data, and choose Download export (.zip). The zip holds every record as JSON and every file, in self-hosted and cloud alike.

## What's in the zip

- `data.json`: the studio, its members, and one list per table: clients, projects, notes, activity, packages, proposals and their lines, contract templates, contracts (frozen text, document hash, signer), signature events, invoices and their lines, payment schedules, payments, forms, form requests and submissions, booking links, bookings, project files (metadata), messages, workflows and their runs, imports, imported documents and the audit log. The format is named `clientoro-export/1`.
- `manifest.json`: every file with its kind, original name, size and status (`included`, `missing`, or `skipped_too_large`).
- `files/`: project files, signed contract PDFs and imported PDFs, each named by its id with a safe extension.
- Money is in minor units (cents, pence) with an ISO 4217 code. Dates are ISO 8601 in UTC; event dates are plain dates.

## What's left out

Passwords, sessions and sign-in accounts; the studio's encrypted Stripe key, webhook secret and Google Calendar token (their tables aren't exported); the public link tokens of proposals, contracts, invoices, forms and booking links, which still work; client portal link fingerprints; the hashed sender fingerprints used for rate limiting; raw Stripe events; and CSV rows of imports that never ran. A test fails if a new column that looks secret is added without a decision.

## Limits

The zip is built in memory. Files are stored uncompressed and added up to 200 MB in total (`MAX_EXPORT_FILE_BYTES` in `src/lib/export/workspace-export.ts`); the rest are listed in the manifest as skipped. For a full copy of a large self-hosted instance, back up the database and the MinIO volume instead ([self-hosting.md](self-hosting.md#how-do-i-back-it-up)).

Each export writes a row to the studio's audit log (`audit_log`, kind `workspace_exported`), shown under Past exports. Only the owner can export.

## Deleting a studio

Not self-serve yet. Signed contracts, signature events, payments and sent invoices are legal records protected by database triggers, so a studio that has any of them can't be removed by a cascade delete. Deletion is handled by hand on request until the owner decides how long those records are kept.
