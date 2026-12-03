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
- Licence AGPL-3.0 + CLA: approved by the owner on 2026-12-02.
- Cloud prices, payments model, owning entity: not used in code yet.
- Before the repo goes public:
  - git author name and email in commit history (currently the owner's personal identity);
  - `CLAUDE_CODE_PROMPT.md` names the owner by first name;
  - `.github/workflows/security.yml` calls `aaronyarm/security-baseline`, which links the repo to a personal account and must itself be public for a public caller.

Next: M02 — Data model and CRM.

## M02 — Data model and CRM

- Date: 2026-12-02
- Status: done
- Note: run in the same session as M01, because the owner asked for it ("Go do m02").

Shipped:

- Migration `0001_crm`: `clients`, `projects` (stage enum inquiry | proposal | booked | delivered | archived; status active | on_hold | cancelled; `event_date` as a plain date), `notes`, `activity_events` (append-only, ordered by `clock_timestamp()`).
- Workspace isolation in the database as well as in code: child rows reference parents through composite foreign keys `(workspace_id, parent_id)`, so a row can't point into another workspace. A client with projects can't be deleted (projects will hold contracts and payments).
- Data layer in `src/lib/crm/`: every function takes `db` and `workspaceId` and scopes every query by it. Malformed ids return "not found" instead of a database error. Stage moves and their activity rows are written in one transaction. Search is a case-insensitive substring match on name or email, with LIKE wildcards escaped.
- Studio UI under `/app`: overview (stage counts, upcoming event dates, recent activity, empty state), New inquiry (creates client + project in `inquiry` + first note in one step), clients list with search, client detail (projects, new project, notes, contact, activity), client create/edit/delete, pipeline board with one-click "next stage" and an archived view, project detail with a stage stepper, notes and activity, project edit, studio not-found page.
- Server actions resolve the workspace from the session on every call and validate input with zod. Forms keep what the user typed when the server returns validation errors.
- Test factory: `src/test/factories.ts` (workspace + owner, client, project).

Tests run:

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (27 tests) and `pnpm build` pass.
- New tests: pipeline transitions, input validation, inquiry → proposal flow with the timeline asserted, client CRUD and delete rules, search (name, email, case, literal `%` and `_`, and under 200 ms on 500 clients), workspace isolation (workspace B can't list, search, read, update, delete, move, link or add notes to workspace A's records; the database rejects cross-workspace links).
- Manual check of the production build (`next start` on a PGlite Postgres server) in Chrome: validation errors keep the typed values; New inquiry → project page → Move to Proposal → add note, all inside `/app`; search, pipeline and overview show the data; a second studio account opening the first studio's client and project URLs gets "Not found" and no data, and its search finds nothing.

Known limits:

- A missing record inside a streamed page shows the not-found screen with HTTP 200, not 404, because the status is sent before the streamed part renders (Cache Components). No data is shown.
- No seed data yet (M09). Playwright arrives with M03.
- `docker compose up` still unverified locally (no Docker); see M01.

Waiting for owner approval: unchanged from M01.

Next: M03 — Proposals, contracts, e-sign, signed PDF.

## Design pass — "Studio colour" (between M02 and M03)

- Date: 2026-12-02
- Why: the owner said the first UI looked AI-made. It matched the common generated look (cream background, serif headlines, terracotta accent).
- Research: shadcn/ui (most-starred React UI kit), Radix / Base UI primitives, Twenty (open-source CRM, reference for the studio app), Cal.com (reference for client-facing pages later). The owner chose the "Studio colour" direction.
- Shipped: shadcn/ui (Radix base) components restyled with our tokens; new logo mark and favicon; left sidebar app shell with a slide-out menu on small screens and a user menu with sign-out; condensed Bricolage Grotesque page titles; Today page with a pipeline strip and date tiles for upcoming events; pipeline board in tinted columns; segmented stage stepper; notes with avatars; activity timeline with icons; a confirm dialog for deleting a client (replaces the browser prompt); split-screen sign-in and sign-up; new public home with a pipeline preview.
- Tests run: `pnpm lint`, `pnpm typecheck`, `pnpm test` (27) and `pnpm build` pass. Checked in Chrome against the production build: home, sign-up, Today, pipeline (moving a card works), project, clients list, client detail, and deleting a client through the new dialog.
- Not checked: the small-screen layout at 390px. The browser window couldn't be resized, and the app's `X-Frame-Options: DENY` header blocks previewing it in a frame. The layout is responsive in code (sidebar becomes a menu button below 1024px).
- Known gap: an unexpected server error shows Next.js's default dark error page. A branded error page is still to do.

## Design pass 2: "Fuji morning" (between M02 and M03)

- Date: 2026-12-02
- Why: the owner said pass 1 still looked like a one-shot AI design: rounded corners, pill buttons and the logo top left in a white sidebar. They supplied the "Fuji morning" palette (#F4EAE2, #ECC8B8, #C0B7BE, #7989A7, #3E5079) with a contour-band gradient.
- Shipped: the palette maps to the pipeline stages, dawn to dusk. Square corners everywhere. A narrow indigo rail replaces the sidebar, with a vertical wordmark. New logo mark and favicon. Hanken Grotesk light page titles, with IBM Plex Mono for dates and times. Today has a four-colour stage strip and date tiles edged in each project's stage colour. The pipeline columns are headed by stage-colour bars. The project page has a swatch stage strip. A seeded contour-band sky (`src/components/contour-sky.tsx`) appears on sign-in, sign-up, home and the empty Today page.
- Tests run: `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass. Checked in Chrome against the production build, at a 1910px wide window: home, sign-in, Today, pipeline, project, clients list, client detail and new inquiry.
- Not checked: the small-screen layout. The rail becomes a top bar with a slide-out menu below 1024px, but nobody has looked at it in a browser yet.

## M03 — Proposals, contracts, e-sign, signed PDF

- Date: 2026-12-02
- Status: done
- Migration `0002_esign`: `packages`, `proposals`, `proposal_lines`, `contracts`, `signature_events`; new activity kinds. Money is integer minor units plus currency. Composite `(workspace_id, …)` foreign keys as in M02. Triggers make `signature_events` append-only, freeze a sent contract's text and hash, and stop a signed contract from changing or being deleted.
- Studio: packages (list, create, edit, delete); proposals built from packages and custom lines, with message and last day to accept, sent by email with a private link; contracts with merge fields (`{{client.name}}`, `{{project.event_date}}`, `{{package.name}}`, `{{proposal.total}}` and more), a live preview, unknown-field check, send, void, and signed view with the audit trail and PDF download. Project page lists proposals and contracts.
- Client pages (`/p/proposal/[token]`, `/p/contract/[token]`): accept or decline once; sign with a typed or drawn signature after ticking "I agree to sign electronically"; download the signed PDF. Not indexed; no studio chrome; built for phones.
- On send, the contract's title and text are frozen and their SHA-256 stored. On sign, one transaction checks that hash, builds the PDF (contract, signature, audit page), stores it privately, records the PDF's SHA-256 and a signature event (name, email, method, drawn image, IP, user agent, time, consent, both hashes), marks it signed and moves the project to Booked. Both parties get the PDF by email afterwards; a failed email never undoes a signature.
- Stage side effects (not in the spec; minimal choice): sending a proposal moves an Inquiry project to Proposal; signing moves Inquiry or Proposal to Booked. Accepting a proposal does not change the stage.
- Storage: S3/MinIO (compose now waits for MinIO), local disk for `pnpm dev`. Email: SMTP (Mailpit), SES, or `log`. Fonts: DejaVu Sans vendored in `assets/fonts` (licence included) so names in Hebrew, Arabic, Cyrillic and Greek render. Right-to-left text is not reordered in the PDF (documented).
- Disclaimer on the signing page, public `/e-signatures` page and `docs/e-signatures.md`: simple electronic signature; no AES/QES or "binding everywhere" claim.
- Tests run: `pnpm lint`, `pnpm typecheck`, `pnpm test` (61 tests: money, merge fields, hashing, PDF incl. non-Latin names, document blocks, emails, and an integration suite for the full path, single-use signing, forged proposal responses, tamper detection and database protections) and `pnpm build` pass. `pnpm e2e` (Playwright, local Chrome against the production build on pglite-socket) passes at 1440px and 390px: sign up, inquiry, proposal, client accepts, contract, client signs (typed on desktop, drawn on mobile), downloaded PDF's SHA-256 equals the audit row, second signing refused, project Booked. The E2E saves screenshots at both widths. Reviewed by eye: proposal draft, client proposal, contract draft with preview, client signing (typed and drawn), studio signed view, project page, packages, pipeline, client delete dialog, mobile menu, and the signed PDF (typed and drawn). The other saved screenshots were not opened.
- CI: new `e2e` job (Postgres service, Playwright Chromium). Not run yet: the repo is not on GitHub.
- Never run: SMTP send with the PDF attached, the SES transport, the S3/MinIO driver (tests use memory storage, E2E uses local disk), the compose change (`web` now waits for MinIO's healthcheck), and the CI `e2e` job.
- Decision for M11 (export and delete): the legal-record triggers block deleting a signed contract, so a workspace that has a signature can no longer be removed by cascade. Workspace deletion needs its own path (export, then a controlled purge that respects retention).
- Not done: payment step (M04), branded error page, rate limiting on public actions (single-use status checks guard them for now).

Waiting for owner approval: unchanged from M01.

## M04 — Invoices and payments

- Date: 2026-12-02
- Status: done
- Payments model changed by the owner. Stripe isn't available in Israel, where the operator is, so there is no Clientoro Stripe account and no Stripe Connect platform. Each studio pastes its own Stripe secret or restricted key in Payment settings. The key is checked with Stripe and stored encrypted (`ENCRYPTION_KEY`, AES-256-GCM). Clientoro then registers a webhook endpoint on the studio's account, or shows how to add one by hand. The owner suggested Polar or Paddle. Both refuse businesses whose main offering is human services and both forbid marketplaces, so they can't take studios' client deposits. They remain options for Clientoro's own cloud subscriptions (M11). Payments sit behind a provider-neutral `PaymentGateway`, so Israeli processors or PayPal can be added later. Still no platform fee.
- Migration `0003_invoices`: `stripe_connections`, `invoices` (per-workspace numbers taken under a row lock), `invoice_lines`, `payment_schedule_items`, `payments` (unique per Checkout Session) and `stripe_events` (ids of applied events), plus new activity kinds. Triggers stop payments from being deleted or changing amount, and stop sent invoices from being deleted.
- Studio: Invoices list with the outstanding total; invoice editor (lines copied from the accepted proposal, deposit %, balance date (default two weeks before the event), optional late fee, schedule preview); send, void (only before any money is received); payments list; Payment settings (connect, replace key, disconnect, manual webhook fallback, test-mode label). The project page lists invoices with documents. Activity covers sent, paid, failed, reminder and late-fee events.
- Client page `/p/invoice/[token]`: schedule with a Pay button per due payment (Stripe Checkout on the studio's account), "left to pay", a paid-in-full and a cancelled state, and a clear message when the studio can't take online payments.
- Webhooks: `/api/stripe/webhook/<token>` per studio, verified over the raw body with that studio's secret. The event id is stored in the same transaction as its effects, and payments are unique by Checkout Session, so replays and `completed` plus `async_payment_succeeded` apply once. Bank payments stay "processing" until confirmed and reopen if they fail. A second or mismatched payment is recorded but not applied, and shown in the timeline for a refund in Stripe. The metadata must name the endpoint's own workspace. The return URL never marks anything paid.
- Decisions: overdue takes priority over deposit paid. A late fee is added once, as a new line and a new payment due that day. Reminders go three days before each due date and every three days while overdue, at most five, never within three days of sending. Each reminder is claimed with a guarded update before sending.
- Worker: `src/worker` with pg-boss (hourly `invoice-reminders`), bundled by esbuild into `dist/worker.mjs` (`pnpm build` does it; the Dockerfile copies `dist`). It started against the local Postgres stand-in and registered its schedule; an hourly run was not observed (the reminder logic is covered by integration tests).
- Emails: invoice sent, payment receipt to the client, payment notice to the studio owners, reminders.
- Tests run: `pnpm lint`, `pnpm typecheck`, `pnpm test` (78: schedule maths incl. zero-decimal currencies, field encryption, Stripe signature verification and event mapping, and integration tests for connection, deposit then balance, replay, bank payments, wrong workspace or item, duplicate payments, void rules, database protections, reminders and late fees) and `pnpm build` pass. `pnpm e2e` passes at 1440px and 390px: proposal, accept, contract, sign and PDF hash check, then connect Stripe with a studio key, invoice, client pays the deposit (invoice "Deposit paid"), the webhook replayed (reported duplicate, nothing changes), and the client pays the balance (paid in full). Stripe is `e2e/fake-stripe.mjs`, a local stand-in reached through `STRIPE_API_BASE` that sends real signed webhooks. **Real Stripe test mode has not been exercised: there are no Stripe keys here.**
- Screenshots reviewed: invoice draft, studio invoice after the deposit, client invoice after the deposit (390px), project page at 390px (fixed: the section's buttons overflowed), Payment settings when connected, and the invoices page with the "Connect your Stripe account" notice at 390px.
- Never run: real Stripe API, real email delivery, `docker compose`, the CI `e2e` job.
- Deferred from M03: `signature_pad` for drawn signatures and `bidi-js` for right-to-left text in PDFs.
- M11 note: payments and sent invoices also block a workspace cascade delete.

Waiting for owner approval: the payments model is now "studio's own Stripe key" (owner's decision this session). Other items are unchanged from M01.

## M05 — Lead forms, questionnaires, scheduler

- Date: 2026-12-02
- Status: done
- Migrations `0004_forms_scheduler` and `0005_booking_rate_limit` (adds `bookings.sender_hash`): `forms` (lead or questionnaire, fields as JSON, public token), `form_requests` (a questionnaire sent to a project, fields frozen at send time), `form_submissions` (answers with the fields as the client saw them), `booking_links`, `bookings`, `calendar_connections` (Google refresh token encrypted) and `notes.source`. Also new activity kinds: form sent, questionnaire sent and answered, booking made and cancelled.
- Forms (`src/lib/forms`): a plain builder (add, edit, reorder, remove, required, "show only when" an earlier choice has a given answer). One function, `visibleFields`, decides what's shown in the browser and what's kept on the server, so hidden questions are never required and their answers are never stored. Conditions can only point at earlier questions, and moving or deleting a source clears stale conditions. Answers are checked by type: email, date, number and choices from the list.
- Inquiry forms: hosted at `/f/<token>`, embeddable with `?embed=1`. The form page gives an iframe snippet with a small script that resizes the frame. Only `/f/*` may be framed (`frame-ancestors *`); everything else now sends `frame-ancestors 'none'` as well as `X-Frame-Options: DENY`. Name and email are always asked and required. Phone, event date and message fill the client, the project and a note, and other answers go into the note. A reply creates a client and an Inquiry project in the form's workspace and emails the owners.
  - Decision: a repeat email reuses the existing client and adds a project.
  - Spam: a honeypot field, and a limit of 5 replies per sender per form per 10 minutes. The limit counts a SHA-256 of the IP and the form; the IP isn't stored. Requests with no IP (no proxy header) share one bucket, so the limit still holds.
  - Mapped questions: a question stops filling the client or project when its answer type no longer fits (for example "Event date" changed to a short answer). Its answer goes into the note instead, never into the date column.
- Questionnaires: sent from the project page with a private link `/p/questionnaire/<token>` by email. The client answers once (locked request, plus a unique submission per request). The studio sees the answers and the status "Answered", and gets an email. The portal list waits for M06.
- Scheduler (`src/lib/scheduling`):
  - Booking links set length, weekly hours, time zone, buffers before and after, minimum notice, days ahead, and an optional project per booking. Slots are wall-clock times in the link's zone, computed with `@date-fns/tz` (small, MIT). Times skipped when clocks go forward are left out.
  - Bookings never overlap across all of a workspace's links, buffers included (buffers don't stack). The server recomputes the open slots and never trusts the posted time. `bookSlot` checks under a `FOR UPDATE` lock on the workspace row, so the check works the same on PGlite, the PGlite server and Postgres; btree_gist isn't available on the PGlite server. PGlite runs one transaction at a time, so the concurrent-booking test never actually waits on the lock: **the lock has not been tested under real contention on Postgres.** A partial unique index on (workspace, start) for confirmed bookings backs it up.
  - Abuse: the booking form has the same honeypot, and a sender (hashed IP and workspace, shared bucket without an IP) can make at most 3 bookings per studio per hour.
  - Booking emails the client a confirmation with an .ics invite, and emails the owners. The studio can cancel; clients change times by replying until the portal.
- Google Calendar (optional, env-flagged by `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`/`ENCRYPTION_KEY`): OAuth with a state cookie, `calendar.freebusy` scope only, fetch-based (no SDK), refresh token encrypted. Busy times hide slots and are checked again at booking. Disconnecting revokes the token and falls back to Clientoro's own bookings.
  - Decision: if Google errors, slots and bookings use Clientoro's own bookings only, so an outage doesn't close the booking page. A time busy only in Google could be booked during an outage.
- Studio UI: Forms (list, builder with share link and embed code, latest replies), questionnaire answers page, project page (questionnaire section, questionnaires in the documents list), Bookings (coming up, cancel, booking links, Google Calendar panel), booking-link editor. The rail gains Bookings and Forms. Notes from a form show the form's name instead of "Former member".
- Tests run: `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass. `pnpm test` has 100 tests; the new ones cover:
  - conditions and answer checks;
  - a lead form posting into the right workspace and nowhere else, with client reuse;
  - required answers, unknown tokens, the rate limit and archived forms;
  - locked name and email;
  - questionnaire freeze, answer once, and isolation;
  - slots in a time zone, across the March clock change, the skipped hour, notice, buffers and busy times;
  - three concurrent bookings of overlapping times (exactly one succeeds);
  - back-to-back bookings and overlaps across two links;
  - off-grid, past, after-hours and closed-day times refused;
  - cancel frees the slot;
  - Google busy times hiding a slot, the Google-error fallback, and disconnect falling back;
  - the OAuth URL scopes, and code exchange and free/busy against a fake Google;
  - the booking rate limit (including no-IP senders), the .ics invite's escaping and UTC times, and a mapped question whose type changed.
- Fixed a flaky M04 test: the encryption tamper check sometimes changed nothing (it replaced a character with the same one). It now flips a ciphertext bit.
- `pnpm e2e` passes at 1440px and 390px (both specs, 6 tests), with a new `e2e/forms-scheduler.spec.ts`:
  - build a lead form with a conditional question;
  - check the frame headers on `/f` and elsewhere;
  - a visitor sees the conditional question appear only for "Referral", is told it's required, and sends;
  - the form works inside an iframe on another page;
  - the project appears in the pipeline with the answers;
  - a questionnaire with a conditional question is sent, answered and read;
  - a booking link is set up and a slot booked; the slot disappears and can't be booked again; the studio sees the booking.
- Screenshots reviewed: forms builder (desktop), lead form (390px) and embedded, project from a form (both widths; fixed the "Former member" label), questionnaire answers, booking page, booking details (390px), booking-link editor (390px), Bookings page (both widths), form builder and slot picker at 390px.
- Seen in the E2E app log: two Better Auth session reads failed with `portal "" does not exist` on the PGlite server stand-in (one connection, concurrent queries). The tests passed. This has not been checked against real Postgres.
- Never run: real Google OAuth or Calendar (no Google credentials here), real email, `docker compose`, the CI e2e job. No test checks the booking and inquiry emails' content beyond the invite.
- Not built (out of scope): client self-service reschedule and cancel (M06 portal), round-robin, payments on booking, workflows (M07).

## M06 — Client portal and messaging

- Date: 2026-12-02
- Status: done
- Migrations `0006_client_portal` and `0007_portal_link_kind` (marks links made for message emails): `portal_links` (SHA-256 of the token only, expiry, revoked, last used), `project_files`, `messages`, and activity kinds for links, revoking, messages and files. `Storage` gained `delete` (memory, local disk, S3/MinIO).
- Portal (`src/lib/portal`, pages under `/p/[token]`):
  - Home lists the client's projects (archived ones hidden, and they don't open by URL either), how many things wait on them, and upcoming bookings (including bookings with no project).
  - Project page: progress, documents the studio has sent (drafts and void contracts never shown; each links to its existing private page) with statuses in the client's words, upcoming bookings for that project, the message thread and files.
  - Everything is scoped by the token's workspace and client. Project and file ids in the URL are filters inside that scope. `src/lib/portal/scoped.ts` checks the token again on every action and download, so expiry and revoking take effect at once.
- Links:
  - Studio: "Email a portal link" on the client page. Emailed when the client has an address and shown once for copying.
  - Decision (owner to confirm): links are multi-use for 14 days, not single-use, because mail scanners open links first. The spec says "single-use or short-lived"; 14 days is at the long end.
  - Expired links offer "Email me a new link", sent only to the email on file (no typed-address lookup, so no email enumeration across studios).
  - "Turn off links" revokes every link the client has, expired ones included, so an old link can't ask for a new one. A studio reply only carries a fresh link while the newest link isn't revoked, so replying never turns access back on.
  - Proposal, contract and invoice links sent separately keep working after a revoke (documented in `docs/portal.md`).
- Messages: one thread per project. Studio messages email the client (reply-to the member); client messages email the owners (reply-to the client). Emails go after the message is saved and never undo it.
- Files: up to 10 MB, extension allowlist (PDF, images, Office, text, CSV, ZIP); the stored type comes from the extension, never the browser. The storage key is built from the file id, never the name. Downloads are attachments (`filename*=UTF-8''` for non-ASCII names), `Cache-Control: private, no-store`, `nosniff`. Removing a file (after a confirm) hides the row and deletes the object.
- Limits: new links 5 per client per hour. Links inside message emails are flagged and don't count toward it or show in the client page's link count, so a busy thread never blocks a new link; client messages and uploads 20 per project per hour each.
- Config: `serverActions.bodySizeLimit` and `proxyClientMaxBodySize` are 11 MB. This raises the limit for every server action, including the public `/f` and `/b` forms.
- Tests run: `pnpm lint`, `pnpm typecheck`, `pnpm test` (110 tests) and `pnpm build` pass. New tests cover:
  - a token opening only its client's projects (not another client in the same studio, not another studio);
  - hash-only storage, malformed tokens, expiry and fresh links, revoking (expired links included, no way back), `portalIsOn`;
  - link limits: message-email links neither use up the budget nor count as links;
  - message post, upload and download refused for revoked, expired, other-client and other-studio cases;
  - file size, type and name checks (Hebrew name, path stripped, key without the name), bytes deleted on remove, upload limit, download headers;
  - message length checks, client limit, studio never limited.
- `pnpm e2e` passes at 1440px and 390px (3 specs, 8 tests), with a new `e2e/portal.spec.ts`: sent proposal shown and draft contract hidden; a 9.5 MB upload with a Hebrew name through the studio (proxy and action limits) and downloaded intact by the client; messages and files both ways; an HTML upload refused; the studio removes a file; another client's project and file refused; a revoked link refused on pages and downloads.
- Screenshots reviewed: client page portal panel, portal home (both widths), client page panel (both widths), portal project (both widths), studio project thread (390px), revoked link (390px). Fixed the upload button's alignment.
- Seen in the E2E app log: the same PGlite server quirk as M05 (one Better Auth session read failed). Tests passed.
- Never run: real email delivery, MinIO (S3 `delete` untested against a real bucket), `docker compose`, the CI e2e job. The expired-link page and its "Email me a new link" button have never been rendered in a browser; only the logic is unit-tested.
- Not built: a storage cap per studio or project (a client link can add up to 200 MB per project per hour), unread counts or a studio inbox, client self-service reschedule, message attachments (files are separate), virus scanning of uploads.

## M07 — Workflows

- Date: 2026-12-02
- Status: done
- Migration `0008_workflows`: `workflows` (trigger, ordered steps as JSON, on/off, `enabled_at`, template key) and `workflow_runs` (frozen steps, current step, status, next run time, attempts, log; unique per workflow and event). Index on `activity_events (kind, created_at)`.
- Engine (`src/lib/workflows/engine.ts`): triggers are read from activity events written in the same transaction as the change. A tick makes sure every studio has its defaults, starts runs for new events (only events after the workflow was turned on, at most 7 days old), and takes due steps. Each step runs in a transaction that locks the run row; emails go after commit and a failed email is logged, not undone. A throwing step is retried after 5 minutes, 3 tries at most. Runs stop when the workflow is turned off or the project archived; the studio can stop one by hand.
- Triggers: inquiry received, proposal accepted, contract signed, payment received, booking created, plus invoice sent (not in the spec's list; needed for the "remind after 3 days" default).
- Steps: send proposal (from a package), contract, invoice, questionnaire, email (with merge fields), wait N days, send reminder. Send steps skip when the document already exists.
- Defaults per studio: inquiry, then send a proposal (off until a package is chosen); payment, then send a questionnaire (off until one is chosen); invoice sent, wait 3 days, remind (on).
- Studio UI: Workflows in the rail (list with on/off and recent runs), a workflow editor (steps with add, edit, move, remove; name and trigger), and an Automations section with each run's log on the project page.
- Worker: `workflow-tick` pg-boss schedule every minute; `node dist/worker.mjs --once` runs one tick without pg-boss.
- Decisions for the owner:
  - Defaults that send documents start off, so no client gets a document the studio hasn't picked.
  - Invoice reminders "reuse the engine" only in part: the hourly M04 job still runs, and it and the workflow reminder step share `remindInvoice` with its guarded claim, so they never double-send. Removing the hourly job would leave studios that turn the default off with no reminders.
  - `invoice_sent` is an extra trigger.
  - Emails are at most once: a worker crash between the commit and the send leaves the step done with no email and no log line. Sending before commit would risk duplicates instead.
- Bound action arguments (step position, move direction, on/off) are checked in the data layer; forged values change nothing.
- Tests run: `pnpm lint`, `pnpm typecheck`, `pnpm test` (124 tests) and `pnpm build` pass. New tests cover:
  - acceptance: a lead form reply with the default workflow on sends one proposal and one email; a second tick and a re-processed run add nothing;
  - two workers on the same run take the step once;
  - no replay of events from before the workflow was turned on or its trigger changed;
  - waits, merge fields, turning a workflow off cancelling a waiting run, archived projects stopping runs;
  - a foreign package id refused when saved and, if written into the JSON directly, failing the run;
  - a failed email logged without undoing the step;
  - defaults created by the worker, idempotently;
  - the reminder step and the hourly job at the same moment send one reminder;
  - an accepted proposal sending a contract and an invoice;
  - two payments on one project sending the questionnaire once;
  - a step that throws retried after 5 minutes, then stopped after 3 tries with nothing sent;
  - forged step positions, directions and on/off values refused.
- `pnpm e2e` passes at 1440px and 390px (4 specs, 10 tests), with a new `e2e/workflows.spec.ts`: the proposal default refuses to turn on without a package, gets one, turns on; a lead form reply; one worker tick; the proposal and the run log on the project page; a second tick changes nothing.
- Screenshots reviewed: workflows list (both widths), editor (both widths; at 390px the step edit form is indented and narrower, left as is), project automations (both widths), runs list (desktop). Fixed a screenshot taken before the page loaded.
- Seen in E2E: the worker's connection to the PGlite server is often reset (`read ECONNRESET`) while the app is connected; the spec retries. Raising pglite-server's connection limit to 100 made no difference. Real Postgres hasn't been run here.
- Never run: the pg-boss `workflow-tick` schedule itself (only `--once`), real email, `docker compose`, the CI e2e job. The contract-signed and booking triggers, and the payment trigger from a real webhook, are covered by the shared event query but have no test of their own (the payment test inserts the activity rows directly). No test checks that a foreign questionnaire id is refused (only the package case).
- Not built: branches or conditions, per-step send times (steps run within a minute of being due), editing a run in progress.

## M08 — HoneyBook / Dubsado importer and AI template rebuild

- Date: 2026-12-02
- Status: done
- Migration `0009_importer`: `imports` (source, kind, headers, the uploaded rows until the import runs, mapping, date order, counts, per-row report), `import_documents` (imported PDFs; composite foreign key to clients; studio-only), `contract_templates`.
- Libraries: papaparse 5.7 (MIT) for CSV, unpdf 2.2 (MIT) for PDF text.
- CSV import (`src/lib/import`):
  - Upload: HoneyBook, Dubsado or another tool; contacts or projects. Up to 2 MB and 5,000 rows. UTF-8 with or without BOM, Excel windows-1252 text, comma, semicolon or tab, quoted newlines. Spreadsheet files, binary files, empty files, header-only files, unclosed quotes and rows with extra values get a plain message with the line, never a 500.
  - Columns: matched by common header names (the real export headers are not published, and neither search found them), shown with the first rows, and changeable. Address and notes take several columns. The studio picks the date order: month first, day first or year first.
  - Run: claimed with a guarded update (a double submit runs once), then each row. Contacts dedupe by email (case-insensitive, also inside the file), or by name when there's no email. Projects find their client by email; with no email, by name when exactly one client has it (several with the same name: a new client and a review mark); else they create it; a project with the same client, name and date is skipped. Stage words map to the pipeline; unknown words start as inquiry and the row is marked for review. Unreadable dates are never guessed.
  - Report: every row is imported, needs review (with what to check) or skipped (with why). It stores line, outcome, reason and the client or project id only; the uploaded rows are deleted when the import runs.
  - Imports write only `client_created` and `project_created` activity, so they never start a workflow or send an email (tested with every default workflow on).
- PDFs: magic bytes checked, 10 MB cap, text read from up to 60 pages. Scanned, broken or long files are kept with empty text and no crash. Stored per studio, optionally on a client, shown on the import page and the client page, downloaded through a studio-only route, never in the portal. Deleting a client deletes its imported files.
  - Without AI: "make a template from the text": a contract template, a questionnaire from the lines ending in "?", or a package with the text as its description.
  - With AI (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, any OpenAI-compatible API): JSON reply, 90-second timeout, reply size cap, error messages without the provider's body. The reply is validated with zod and the existing form-field, package and contract-template schemas; the result is a draft. Each document becomes a template once (claimed, and rolled back if another attempt won).
- New contracts can start from a contract template (a select next to "New contract" on the project page). Templates are edited at `/app/templates/[id]`, which flags unknown merge fields.
- Fixtures in `src/db/fixtures/imports/`: HoneyBook-style and Dubsado-style contacts (10 each) and projects (5 each), a file with mixed problems, and three bad files. Invented names, `example.com` emails, 555-01xx phones. The README there says the headers are guesses.
- Docs: `docs/migrate-honeybook.md` and `docs/migrate-dubsado.md` with the "not affiliated" line and the §7.8 export statements. `.env.example` and `docker-compose.yml` have the AI settings (empty by default).
- Decisions for the owner:
  - The import runs inline in the server action, not as a pg-boss job: 5,000 rows is small, the run is a plain function with a persisted record like the workflow tick, and the queue has never run here. Moving it to the worker later only needs a job that calls `runImport`.
  - A contact's event date goes into the client's notes (clients have no date column). Projects carry dates.
  - A rebuilt contract becomes a new `contract_templates` row (there were no contract templates before). The workflow "send contract" step still uses the default text.
  - `AI_MODEL` is required alongside the two settings in the spec, rather than guessing a model name.
  - Payments and invoices are never imported; totals become a project note, kept exactly as written (the file's currency may differ from the studio's), and the row is marked for review.
  - The AI settings are server-wide. On cloud, any studio could run rebuilds on the operator's key with no per-studio limit, and a failed rebuild can be retried without end. Decide limits (or per-studio keys) before turning AI on in cloud.
- Tests run: `pnpm lint`, `pnpm typecheck`, `pnpm test` (138 tests) and `pnpm build` pass. New tests cover:
  - acceptance: the HoneyBook-style fixtures import 10 contacts and 5 projects; a second run skips all 15; with every default workflow on, a tick starts no run and sends no email;
  - the Dubsado-style fixtures with first and last names and day-first dates;
  - a projects file with names and no emails attaching to the imported contacts, and the report never repeating cell values;
  - the per-row report on the mixed-problems file (blank row, bad date, bad email, no name, duplicate email in another case), and no names or emails in the report;
  - each bad file refused with its code and line, and nothing stored;
  - BOM, windows-1252 and quoted newlines;
  - another studio's import refused, forged column indexes and date orders refused, and two runs at once importing once;
  - date, stage and amount parsing;
  - PDFs: text read, kept on a client, downloaded intact, contract template made once and used for a new contract (not across studios); non-PDF, empty, other studio's client and unknown kinds refused with nothing stored; a PDF with no text kept and the AI step not called; AI rebuild of a questionnaire (bad types and options cleaned) and of packages; bad AI replies recorded without creating anything; the HTTP client's request shape and error handling.
- `pnpm e2e` passes at 1440px and 390px (5 specs, 12 tests), with a new `e2e/import.spec.ts`: a bad CSV message, contacts and projects imported with the report, the project note with totals, a contract PDF kept on a client and made into a template without AI, and a new contract started from that template.
- Timing: a 5,000-row contacts import took about 8 seconds on in-memory PGlite. Real Postgres over a network will be slower (several queries per row); a reverse proxy with a short timeout could cut a maximum-size import off. Not measured on Postgres.
- Screenshots reviewed: import page (desktop), bad-file message (390px; fixed a doubled line number), columns (both widths), report (both widths), client page with an imported PDF (390px), contract template (desktop), project with the template choice (390px).
- Seen in E2E: one full run timed out on three mobile tests (esign, forms, import); later, two full runs in a row on one server passed except for a test bug since fixed. The cause of the timeouts is unknown. The app log also shows a Next.js "unstable value `new Date()` while prerendering" error for `/p/[token]/projects/[projectId]` (from M06); the page renders and its tests pass. Not fixed here.
- Never run: a real HoneyBook or Dubsado export (the headers are guesses), any real AI endpoint (only an injected fake and a stubbed fetch), an encrypted PDF, MinIO storage for imported PDFs, unpdf inside the Docker image, `docker compose`, the CI e2e job. No test runs two template rebuilds of one document at once (the claim is in code only).
- Known gaps: an import left at the column step keeps its uploaded rows until discarded; an import that crashes mid-run stays "importing" with its rows and can't be discarded from the UI. The AI reply size is checked after the whole body is read.
- Not built: importing invoices or payments, a "create template" path for packages beyond one package per PDF without AI, custom fields, editing an import after it runs (import again instead), moving imports to the worker.

## M09 — Seed, README, cornerstone marketing, llms.txt

- Date: 2026-12-02
- Status: done, except running `docker compose up` (no Docker on this machine).
- Demo seed (`src/lib/demo/seed.ts`, runner `src/seed/index.ts`, bundled to `dist/seed.mjs`):
  - "Northlight Studio", London, GBP, VAT label and a placeholder VAT number, Europe/London time zone. Owner `demo@example.com`; password from `DEMO_PASSWORD` (12+ characters, refused if it starts with `change-me`, never printed).
  - 8 invented clients (@example.com), 6 projects across inquiry, proposal, booked and delivered, 2 packages, 1 accepted proposal (plus one sent and waiting), 1 signed contract with its audit row (documentation-range IP 198.51.100.24, user agent "Demo data (no real signer)"), 1 invoice with the deposit paid (recorded through `applyBillingEvent` with `demo` ids, no Stripe account), 1 questionnaire sent, 1 booking link, 1 queued reminder (the default "remind about unpaid invoices" run, waiting three days), and 3 templates (wedding contract, portrait contract, inquiry form). Dates are relative to the run date.
  - Everything goes through the app's data functions, so the legal-record and payment triggers apply. The seed sends no email (data functions never send; the engine gets a mailer that throws), but the queued reminder is real: the worker emails it to the demo client's example.com address about three days later (documented).
  - One transaction: a failed step (tested with a storage that throws) keeps nothing, so "already exists" always means a complete demo.
  - Idempotent by the `northlight-studio` slug. Refuses `DEPLOYMENT=cloud`.
  - Run with `pnpm db:seed` (builds the bundle, reads `.env`), `docker compose run --rm web seed` (new entrypoint command; migrates first), or the "Load demo" button on `/login`, shown and accepted only when `NODE_ENV=development`.
  - Decision: the demo owner becomes the first user, so self-host sign-up closes (tested). The docs say to seed a throwaway instance. The signed demo contract also blocks deleting that workspace (the M03 trigger).
- Marketing (`src/app/(marketing)`, data in `src/lib/marketing/facts.ts`):
  - Pages: `/`, `/open-source`, `/self-hosted`, `/honeybook-alternative`, `/dubsado-alternative`, `/honeybook-vs-dubsado`, `/honeybook-pricing`, `/honeybook-price-increase`, `/dubsado-pricing`, `/pricing`, `/ai-information`; `/llms.txt` (route) with a repo copy `llms.txt`; `/robots.txt` allowing GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot and Google-Extended, and keeping `/app`, `/api`, `/p`, `/f`, `/b`, `/login`, `/signup` out. All static.
  - Each cornerstone page: a two-sentence lead, a price table dated 2 December 2026 with sources, per-persona verdicts, an FAQ with matching `FAQPage` JSON-LD. Shared layout: `Organization` and `SoftwareApplication` with offers, and the "not affiliated" footer. `/self-hosted` adds `HowTo`.
  - Prices were read on 2 December 2026 from the HoneyBook, Dubsado, Moxie and Bonsai pricing pages and HoneyBook's payments page. Non-price cells (e-sign, payments, importer) say only what those pages or Dubsado's import help page state; the rest read "Not checked". Comparative opinions about competitors were cut. They match the spec's figures, with these notes on the pages: HoneyBook's page showed a holiday discount (list prices shown); Dubsado's page shows yearly prices only ($335, $525), so the $35/$55 monthly figures and the 1 December 2025 increase are cited to a third-party article; Bonsai's page doesn't say which plan has automations; Moxie and Bonsai importers are marked "Not checked". HoneyBook's help article on the February 2025 change returned 404, so the earlier prices and the date are cited to a third-party article and labelled as reported (one source gives the new Premium price as $125; HoneyBook's own page shows $129).
  - Public copy follows the build, not the spec's earlier plan: payments through each studio's own Stripe key (no Connect), online payments only where Stripe operates, cloud not open and prices proposed, no SMS, custom domains or team invites, simple electronic signatures, not HIPAA, "no import is perfect".
  - JSON-LD offers list only the free self-hosted edition, since the cloud is not open.
  - No domain is approved, so there are no canonical URLs or sitemap. `REPO_URL` (and `Organization.sameAs`) points at `github.com/aaronyarm/clientoro`, public since 2026-12-02; move it if a `clientoro` organisation is created.
- README rewritten per §12 (one-liner, five-way table, quick start, demo seed, links, licence, not-affiliated line); a test checks its table against `facts.ts`. New `docs/self-hosting.md` and `docs/environment.md` (built from the variables the code reads, checked against `.env.example` and `docker-compose.yml`). `.env.example` and compose gained `DEMO_PASSWORD`.
- Fixed (from M04): the project page showed every invoice as £0.00. `listInvoicesForProject` selects from one table, where Drizzle leaves column names unqualified, so `"id"` in the total and paid subqueries bound to the inner table. The outer columns are now named in full; the seed test checks the totals.
- Tests run: `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass. New tests: the seed (refusals, exact §11 counts, signed contract and audit row, partial invoice and listed totals, the waiting reminder run, example.com emails, sign-up closed, second run adds nothing), `llms.txt` equals its repo copy and states its limits, price figures, one "ours" row and sources for every competitor, README matches the facts.
- `pnpm e2e` passes at 1440px and 390px (36 tests; marketing and demo specs rerun after review fixes, 24 tests) on a fresh PGlite server seeded with `node dist/seed.mjs` (run twice: second run "already exists"): new `e2e/marketing.spec.ts` and `e2e/demo.spec.ts`.
- Screenshots reviewed: home (both widths), HoneyBook alternative, self-hosted and HoneyBook price increase (390px; tables and the command block scroll in their own box; Self-host moved next to Tool), HoneyBook vs Dubsado and pricing (desktop), demo project (desktop; found the £0.00 bug), demo pipeline (390px).
- Never run: `docker compose up` or `docker compose run --rm web seed` (the image has not been built here; the seed bundle loads `assets/fonts` from the working directory, which the image copies), the "Load demo" button (dev server not started), the CI e2e job.
- Left for M10: `/for/photographers`, `/migrate/*`, `/templates/photography-contract`, `/client-portal`, Coolify and Unraid notes.

## M10 — Verticals, migration guides, contract template, Coolify and Unraid

- Date: 2026-12-02
- Status: done, except running `docker compose up` or a Coolify deploy (no Docker on this machine).
- Pages: `/for/photographers`, `/client-portal`, `/migrate/honeybook`, `/migrate/dubsado` (visible steps and HowTo JSON-LD built from one array; no time estimate), `/templates/photography-contract`. Each has the two-sentence lead, the dated comparison table, verdicts and an FAQ with FAQPage JSON-LD. Added to the footer, `CANONICAL_PAGES` and `llms.txt`.
- Contract template: one source (`src/lib/templates/photography-contract.ts`) rendered three ways: the in-app body with known merge fields only, a DOCX (`docx`, MIT) and a PDF with [bracketed] blanks. The lawyer-review disclaimer is inside both files, and governing law is left blank. Downloads at `/downloads/photography-contract.{docx,pdf}`, built per request, no email gate. The PDF carries the template's version date, not the build time (tested); the DOCX library stamps its own creation date.
- In the app: "Add the photography contract" under Contract templates on `/app/import` (always shown now). A PGlite test makes a contract from it and sends it. "Use in Clientoro" sends logged-out visitors to sign in; the page says it needs a self-hosted studio.
- Vendor help pages linked from the migrate pages were fetched on 2026-12-02 and load (HoneyBook contacts export; Dubsado contact list and project export).
- Coolify: `docker-compose.coolify.yml` (no published ports, `SERVICE_URL_WEB_3000`, generated passwords, `SERVICE_REALBASE64_ENCRYPTIONKEY`, required `SMTP_URL` and `EMAIL_FROM`, no Mailpit) and `docs/coolify.md`. Untested. A test keeps its app variables in step with `docker-compose.yml`, which is unchanged.
- Unraid: `docs/unraid.md`. No Community Applications template; it names Compose Manager Plus as listed in Community Applications on 2026-12-02. Untested.
- Empty states: signed up a fresh studio in E2E and reviewed every rail page at 1440 and 390. None was bare (each has a sentence and an action), so no copy changed. The spec now waits for streamed sections before the screenshot.
- The in-app version of the portfolio opt-out says "tells the Photographer in writing", since a client signing in the browser has no box to tick.
- Corrected while writing: currency has no settings screen yet, so the photographers FAQ says new studios start in US dollars.
- Tests: 153 unit tests. Full E2E: 49 of 50 passed; the e-sign deposit flow failed once on a visibility wait while the stand-in worker logged query failures against the single-connection PGlite server, then passed on rerun. Marketing (32) and empty states/templates (4) pass on the final build.
- Coolify URL: `APP_URL` reads `${SERVICE_URL_WEB_3000}`, the form Coolify's docs show; whether the portless name resolves the same is not stated there, so it isn't used.

## M11 — Cloud stubs: plans, billing page, export

- Date: 2026-12-02
- Status: done, except running `docker compose up` (no Docker on this machine).
- Export: Settings, then Export your data (owner only, POST from a form, `no-store` attachment). One zip: `data.json` (every workspace table, column lists with secrets left out), `manifest.json` (every file and whether it is included) and `files/` (project files, signed contract PDFs, imported PDFs, named by id). Files are stored uncompressed and stop at 200 MB in total (the zip is built in memory in the web process); the rest are listed as skipped. Each export writes an `audit_log` row (migration 0010), shown under Past exports. `fflate` (MIT) builds the zip. See `docs/export.md`.
- Tests: two studios, where the export of one holds nothing of the other; known Stripe values and every public token and portal hash are absent; the signed PDF is included; missing files are listed, not fatal. A test fails if a workspace table is not exported or a secret-looking column is undecided.
- Settings: a Settings page (Payments, Plan, Export) reached from the account menu on desktop and the menu sheet on mobile.
- Plan: `/app/billing`. Self-host says every feature, free. Cloud shows the current plan and the proposed Solo and Studio prices from `facts.ts`, read-only: no checkout, no card, no plan switch, no limits enforced.
- Cloud sign-up: already opened a separate `cloud_solo` workspace per user (existing test). The sign-up page now says the cloud is in preview and nothing is charged. Checked in an extra E2E run with `DEPLOYMENT=cloud` (`E2E_DEPLOYMENT=cloud`).
- Privacy and DPA: `/privacy` and `/dpa`, marked as drafts no lawyer has reviewed, with no entity named and no compliance claims. They list only the data flows the code has (operator's email provider, the studio's own Stripe, Google Calendar if connected, AI provider if set up; no telemetry). Legal pages, so no price table or verdicts. In the footer, not in `llms.txt`.
- The download route checks the Origin against the Host the browser used (`x-forwarded-host` behind a proxy), not the server's own address, so exports work behind Docker and proxies.
- Audit (§8): exports write `audit_log`. Signatures are recorded in `signature_events`, payments in `payments` and the activity timeline, imports in `imports` with their per-row report.
- On a cloud instance the marketing pages still say the cloud is not open while sign-up says preview; fine for a stub.
- Marketing lists inside `Prose` now show bullets.
- Tests: 158 unit tests. Full E2E (self-host): 54 passed, 2 skipped (the cloud-only test). After the review fixes, `e2e/settings.spec.ts` passed again in both modes (self-host server on `-H 0.0.0.0`, browser on localhost). Screenshots reviewed at both widths: settings, plan (self-host and cloud), export, privacy, DPA.

### Owner approvals added by M11

- Cloud subscription provider: Polar proposed (Stripe isn't available to the operator in Israel); no billing code until approved.
- Retention period for signed contracts and payments, which decides how studio deletion works. Until then deletion is a manual request.
- Legal review of `/privacy` and `/dpa`, and the owning entity to name in them.

Next: none in the spec. After M11, work happens only when asked (see the list after M11 in CLAUDE_CODE_PROMPT.md).

## After M11 — MinIO removed from the default stack

- Date: 2026-12-02
- Why: the first CI run on GitHub failed in `compose-smoke` with "pull access denied for minio/minio". MinIO's free images were removed from Docker Hub, and the last free release is reported to carry an authentication bypass (CVE-2026-40344), so pinning it is not an option. The owner chose local disk.
- Change: `docker-compose.yml` and `docker-compose.coolify.yml` keep files on a `storage-data` volume shared by web and worker (`STORAGE_DRIVER=local`, `STORAGE_DIR=/app/data/storage`); `STORAGE_DRIVER=s3` with the `S3_*` variables still uses any S3-compatible service. No more `MINIO_ROOT_*` variables. The image creates `/app/data/storage` owned by the app user, and `compose-smoke` now checks both containers can write to it. Local writes are atomic (temporary file, then rename), with a test.
- Deviation from `CLAUDE_CODE_PROMPT.md`, which lists MinIO in the compose stack; the spec file is left as written.
- CI on GitHub (run 46891920531): check, e2e and compose-smoke all passed. This is the first time `docker compose up` has run.

## After M11 — Cloud billing with Polar (test mode)

- Date: 2026-12-02
- Status: built and tested against a local Polar stand-in. Branch `cloud-billing`, not merged. No Polar account exists yet, so nothing has run against Polar's sandbox.
- Owner decisions (2026-12-02): Polar for cloud subscriptions (approves the pending item); a 7-day free trial with no card; when the trial ends or a subscription lapses, the studio becomes read-only and its clients are unaffected.
- How it works (`docs/cloud-billing.md`):
  - Billing is on only with `DEPLOYMENT=cloud` and every `POLAR_*` variable set. Without them the cloud stays the M11 preview. Self-host never runs any of it.
  - Trial: `trial_ends_at` (migration 0011) is set at sign-up once billing is on. Studios from the preview get a full trial from the worker's first tick after billing is switched on, whether or not they visit, so an owner away for a week comes back read-only. `CLOUD_TRIAL_DAYS` (default 7).
  - Access (`src/lib/subscription/access.ts`) comes from the trial end and the subscription row, never from `workspaces.plan`. Statuses `active`, `trialing`, `past_due` keep a studio writable.
  - Read-only: every studio server action that creates, changes or sends calls `requireWritableStudio()`, which sends a read-only studio to the Plan page. Revoking portal access and disconnecting Stripe or Google Calendar stay open. Client paths (portal, forms, bookings, contract signing, invoice payment, the studio's Stripe webhook) are untouched.
  - Worker: workflows and invoice reminders pause for read-only studios. On resubscribe `automations_resume_at` is set, so events and waiting steps from the read-only period are skipped (logged), not sent late.
  - Plan page: trial days left, subscribe (four buttons: Solo or Studio, monthly or yearly; owner only), "Manage subscription" (Polar portal) for subscribers, a page that refreshes until the webhook lands after checkout. A notice bar in the studio layout shows trial days left or read-only.
  - Webhook `/api/subscription/webhook`: Standard Webhooks signature (both key forms Polar uses), 400 when bad; each delivery id applied once; older events ignored; a late event for an ended subscription can't replace a newer active one; unknown products and workspaces logged and acknowledged.
  - Sign-up in the cloud states the trial terms once billing is on.
- Export includes the `subscriptions` table. `/privacy` and `/dpa` drafts name Polar (seller of cloud subscriptions; gets the owner's email and card, never client data).
- Tests: 174 unit tests (one also checks invoice reminders and late fees pause for a read-only studio), including a source check that every studio action file uses the read-only gate except the listed ones (signature against a vector computed with openssl, provider requests, config, access rules, trial start, replay, stale, revoke, cancel at period end, ignored events, workflow pause and no backlog). E2E in cloud mode with `CLOUD_TRIAL_DAYS=0` and `e2e/fake-polar.mjs`: read-only studio blocked, checkout, subscribed, lead form created, cancelled in the portal, read-only, a visitor still sends the form, forged webhook 400 (desktop and mobile). Full self-host E2E: 52 passed, 8 skipped (cloud and demo specs). An extra one-off cloud run with the default 7-day trial (desktop and mobile): sign-up states the trial terms, the bar shows 7 days left, creating works, the Plan page shows the trial, subscribing to Studio yearly picks that product. Screenshots reviewed: read-only Plan page (desktop), subscribed and trial Plan page (mobile).
- CI runs neither billing E2E (`subscription.spec.ts` skips without `E2E_BILLING`).
- Not done: no Polar sandbox run; no email to the owner before the trial ends; no reconciliation with Polar if a webhook is lost for good.

### Owner approvals still open

- Cloud prices. Billing shows the figures in `facts.ts` ($12/$120 Solo, $29/$290 Studio), but Polar charges whatever its products are set to. Marketing pages still say the cloud is not open and prices are proposed.
- Opening the cloud: a Polar account (sandbox first), the four products, and the webhook, per `docs/cloud-billing.md`.
- Retention period and legal review, unchanged.

## After M11 — Cloud billing merged, prices approved

- Date: 2026-12-03
- PR #1 (cloud billing) merged with the owner's OK, after CI passed (check, e2e on Postgres, compose-smoke, security scans).
- Owner approved the cloud prices: Solo $12 a month or $120 a year, Studio $29 a month or $290 a year. "Proposed" is gone from the marketing pages, the Plan page, sign-up, `llms.txt` and the README. The pages still say the cloud is not open yet.
- No Polar sandbox for now (owner, 2026-12-03). Billing stays off until the `POLAR_*` variables are set; see `docs/cloud-billing.md`.
- Still open: name, domain, owning entity, retention period, legal review of `/privacy` and `/dpa`, and a Polar account before the cloud opens.
