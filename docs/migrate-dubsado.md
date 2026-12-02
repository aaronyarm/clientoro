# Moving from Dubsado

Clientoro is not affiliated with Dubsado. Dubsado is a trademark of its owner.

No migration is perfect: after each import, Clientoro shows every row as imported, needs review, or skipped, so you can check what came across.

## What Dubsado lets you export

Dubsado exports contacts as CSV; forms and workflows are rebuilt by hand or via the PDF/AI path.

- **Contacts:** export your contact list as CSV from Dubsado, ticking the fields you want in the export dialog. Check Dubsado's help center for the current steps.
- **Projects:** Dubsado has a separate project export as CSV.
- **Contracts, proposals and questionnaires (forms):** save each as a PDF and upload it here, or rebuild it by hand.
- **Workflows:** rebuild them in Clientoro's Workflows page. Clientoro workflows are linear: one trigger, then steps in order.

Dubsado's export column names depend on the fields you tick. Clientoro matches columns by common names (First name, Last name, Email, Phone, Street address, City, Postal code, Country and so on) and lets you change every match before anything is imported.

## Import order

1. **Contacts.** Go to Clients, then Import. Choose Dubsado and Contacts, upload the CSV, check the columns, choose how dates are written, and import.
2. **Projects.** Upload the project CSV the same way. Each project finds its client by email.
3. **Documents.** Upload contract, proposal and questionnaire PDFs.

Importing the same file twice is safe: clients with the same email, and projects with the same client, name and date, are skipped.

## What happens to each column

The same rules as the HoneyBook import apply; see [Moving from HoneyBook](migrate-honeybook.md#what-happens-to-each-column) for the details. In short:

- First and last name columns are joined into the client's name.
- Lead source, tags and other ticked columns become "Column: value" lines in the notes.
- Totals and amounts paid become a note on the project. Invoices and payments are not imported.
- Dates are never guessed. Pick day first for UK, Australian and European files.
- Importing never emails your clients and never starts a workflow.

## Documents (PDF) and AI

Each PDF is kept with the client you chose and is visible only to your studio. Make a template from its text yourself, or, if the server has an OpenAI-compatible AI service set up (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`), rebuild it with AI. **The PDF's text is sent to that AI provider.** Check every rebuilt template before use.
