"use client";

import { ActionForm, FileField, SubmitButton } from "@/components/studio/form";
import { Label } from "@/components/ui/label";
import { uploadCsvAction, uploadPdfAction } from "@/app/(studio)/app/import-actions";

const selectClass = "h-10 w-full border border-input bg-card px-3 text-sm";

export function CsvUploadForm() {
  return (
    <ActionForm action={uploadCsvAction} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="source" className="mb-2">
            Exported from
          </Label>
          <select id="source" name="source" defaultValue="honeybook" className={selectClass}>
            <option value="honeybook">HoneyBook</option>
            <option value="dubsado">Dubsado</option>
            <option value="other">Another tool or a spreadsheet</option>
          </select>
        </div>
        <div>
          <Label htmlFor="kind" className="mb-2">
            The file holds
          </Label>
          <select id="kind" name="kind" defaultValue="contacts" className={selectClass}>
            <option value="contacts">Contacts</option>
            <option value="projects">Projects</option>
          </select>
        </div>
      </div>
      <FileField
        name="file"
        label="CSV file"
        accept=".csv,text/csv"
        hint="Up to 2 MB and 5,000 rows. Next, you check which column goes where."
      />
      <SubmitButton pendingLabel="Reading…">Upload and check columns</SubmitButton>
    </ActionForm>
  );
}

export function PdfUploadForm({ clients }: { clients: { id: string; name: string }[] }) {
  return (
    <ActionForm action={uploadPdfAction} resetOnSuccess className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="pdf-kind" className="mb-2">
            Document
          </Label>
          <select id="pdf-kind" name="kind" defaultValue="contract" className={selectClass}>
            <option value="contract">Contract</option>
            <option value="questionnaire">Questionnaire</option>
            <option value="proposal">Proposal or price list</option>
          </select>
        </div>
        <div>
          <Label htmlFor="pdf-client" className="mb-2">
            Keep it on a client (optional)
          </Label>
          <select id="pdf-client" name="clientId" defaultValue="" className={selectClass}>
            <option value="">No client</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <FileField
        name="file"
        id="pdf-file"
        label="PDF"
        accept="application/pdf,.pdf"
        hint="Up to 10 MB."
      />
      <SubmitButton pendingLabel="Uploading…">Upload PDF</SubmitButton>
    </ActionForm>
  );
}
