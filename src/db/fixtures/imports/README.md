# Import fixtures

Invented sample files for the importer tests. Every name is made up, every email is at `example.com`, and every phone number is in the 555-01xx range. No real personal data.

The column names are guesses at what a contacts or projects export might look like. They are not copied from a real HoneyBook or Dubsado export, because neither tool publishes its export headers. The importer maps columns by common names and always lets the studio change the mapping.

- `honeybook-contacts.csv`, `honeybook-projects.csv`: 10 contacts and 5 projects, month-first dates.
- `dubsado-contacts.csv`, `dubsado-projects.csv`: 10 contacts (first and last name in separate columns) and 5 projects, day-first dates.
- `mixed-problems.csv`: semicolons, an impossible date, an empty row, a bad email, a row with no name, and a duplicate email in another case.
- `bad-*.csv`: files the importer must refuse with a clear message.
