# Workflows

A workflow is a short list of steps that runs on its own when something happens in a project. Workflows are linear: one trigger, then each step in order. There are no branches or conditions.

## Triggers

| Trigger                 | Starts when                                         |
| ----------------------- | --------------------------------------------------- |
| An inquiry form is sent | a lead form creates a project                       |
| A proposal is accepted  | the client accepts a proposal                       |
| A contract is signed    | the client signs a contract                         |
| An invoice is sent      | the studio sends an invoice                         |
| A payment is received   | a Stripe payment is confirmed by the signed webhook |
| Someone books a time    | a client books through a booking link               |

Triggers come from the project's activity log, which is written in the same transaction as the change itself. A workflow only reacts to things that happen after it was turned on (or after its trigger was last changed). Turning a workflow on never replays old events. Events older than 7 days are ignored, so a worker that was down for a long time doesn't send a flood of week-old emails when it comes back.

## Steps

- **Send a proposal** made from a chosen package. Skipped if the project already has a sent proposal.
- **Send a contract** from the studio's default contract text. Skipped if one was already sent.
- **Send an invoice** made from the accepted proposal, with the studio's deposit settings. Skipped if one was already sent.
- **Send a questionnaire** chosen from Forms. Skipped if that questionnaire was already sent for the project, so a deposit and a balance payment send it once.
- **Send an email** with a subject and message. Merge fields: `{{first_name}}`, `{{client_name}}`, `{{project_title}}`, `{{event_date}}`, `{{studio_name}}`. Unknown fields are left as typed.
- **Wait** 1 to 90 days.
- **Send a reminder** about whatever is still waiting on the client: an unpaid invoice first, then an unsigned contract, a sent proposal, or an unanswered questionnaire. Skipped if nothing is waiting.

A workflow has at most 12 steps. Package and questionnaire choices are checked against the studio when saved and again when the step runs.

## Defaults

Every studio gets three workflows:

1. **Reply to new inquiries with a proposal** (inquiry, then send a proposal). Off until the studio picks a package and turns it on.
2. **Send the questionnaire after the first payment** (payment, then send a questionnaire). Off until the studio picks a questionnaire.
3. **Remind about unpaid invoices** (invoice sent, wait 3 days, send a reminder). On.

Defaults that send documents start off, so no client gets a document the studio hasn't chosen.

## Invoice reminders

The hourly reminder job from M04 still runs. It and the workflow's reminder step share one function (`remindInvoice`), which claims the reminder with a guarded update: at most one reminder per invoice every 3 days, five in total. Both can run at the same moment and the client still gets one email.

## How runs work

The worker runs a tick every minute (`workflow-tick` in pg-boss):

1. It makes sure every studio has its defaults.
2. It starts a run for each enabled workflow and each new matching event. A run is unique per workflow and event (a database index), so a repeated tick starts nothing new.
3. It takes each due step. A step runs inside a transaction that locks the run row, checks the run is still due, does the work, and moves the run on. Two workers can't take the same step.
4. Emails go after the transaction commits and never undo a step. A failed email is written to the run's log and shown in the studio. Emails are sent at most once: if the worker dies between the commit and the send, the step stays done and that email is not sent.

A run stops when the workflow is turned off or deleted, or when the project is archived. A step that throws is retried after 5 minutes, up to 3 tries, then the run stops with the error in its log. The studio can stop a run by hand.

The steps are copied into the run when it starts, so editing a workflow doesn't change runs already in progress (turning it off does stop them).

## Where to see runs

- **Workflows** page: every workflow with its on/off switch, and the latest runs.
- A workflow's page: its steps, settings and runs.
- A project page: an **Automations** section with each run's log.

## Running once

`node dist/worker.mjs --once` runs one tick and exits, without pg-boss. The end-to-end tests use it.
