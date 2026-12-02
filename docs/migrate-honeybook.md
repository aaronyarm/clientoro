# Moving from HoneyBook

Clientoro is not affiliated with HoneyBook. HoneyBook is a trademark of its owner.

This guide covers what you can bring over and how. No migration is perfect: after each import, Clientoro shows every row as imported, needs review, or skipped, so you can check what came across.

## What HoneyBook lets you export

HoneyBook exports contacts as CSV and projects/payments via reports; contracts are PDFs only.

- **Contacts:** download your contacts list as a CSV file from HoneyBook. Check HoneyBook's help center for the current steps.
- **Projects and payments:** export them from HoneyBook's reports as CSV.
- **Contracts, proposals and questionnaires:** save or print each one as a PDF.

HoneyBook's export column names aren't published and may change. Clientoro matches columns by common names (Full Name, Email, Phone, Address, City, Event Date and so on) and lets you change every match before anything is imported.

## Import order

1. **Contacts.** In Clientoro, go to Clients, then Import. Choose HoneyBook and Contacts, upload the CSV, check the columns, choose how dates are written (month first for US files), and import.
2. **Projects.** Upload the projects CSV the same way. Each project finds its client by email; a project with a new email creates the client too.
3. **Documents.** Upload contract, proposal and questionnaire PDFs, optionally keeping each on a client.

Importing the same file twice is safe: clients with the same email, and projects with the same client, name and date, are skipped.

## What happens to each column

- **Name:** a full name column, or first and last name columns joined.
- **Email:** checked; an invalid email is left out and the row is marked for review. A client whose email already exists is skipped.
- **Address:** street, city, state, zip and country columns are joined in file order.
- **Event date on a contact:** saved in the client's notes (clients have no date of their own; projects do).
- **Other columns** you tick under Notes are saved as "Column: value" lines in the client's or project's notes.
- **Stage or status on a project:** words like Inquiry, Lead, Proposal Sent, Booked, Retained, Completed and Archived map to the pipeline stage. Anything else starts as an inquiry and the row is marked for review.
- **Totals and amounts paid:** saved as a note on the project. Invoices and payments are not imported, because Clientoro only records payments it receives itself. Create an invoice for anything still owed.

Dates that can't be read are never guessed: they're left out (or kept as written in the notes) and the row is marked for review.

Importing never emails your clients and never starts a workflow.

## Documents (PDF)

Each PDF is stored and kept with the client you chose. Only your studio sees it; it never appears in the client portal.

- **Without AI:** make a template from the PDF's text yourself. A contract becomes a contract template with the text, a questionnaire becomes a questionnaire with the questions it could find, and a proposal becomes a package with the text as its description. Edit each before use.
- **With AI (optional):** if the server has `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL` set (any OpenAI-compatible API), "Rebuild with AI" turns the PDF into a contract template, a questionnaire, or packages with prices. **The PDF's text is sent to that AI provider.** Don't use it for documents you can't share with them.

Scanned PDFs have no text to read. They're kept as files; retype what you need.

Always check a rebuilt contract against the original before sending it. Imports and AI can miss or reword clauses. A contract template with a field Clientoro doesn't know (like `{{client_phone}}`) can't be sent until you fix it.

## Limits

- CSV: up to 2 MB and 5,000 rows per file. UTF-8, or Excel's Western European encoding. Commas, semicolons or tabs.
- PDF: up to 10 MB and 60 pages for text reading.
