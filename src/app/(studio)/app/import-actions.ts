"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { IMPORT_KINDS, IMPORT_SOURCES, type ImportKind, type ImportSource } from "@/db/schema";
import type { FormState } from "@/lib/crm/form-state";
import {
  addPhotographyStarter,
  contractTemplateSchema,
  deleteContractTemplate,
  updateContractTemplate,
} from "@/lib/docs/contract-templates";
import { fieldErrors } from "@/lib/crm/validation";
import { aiFromEnv } from "@/lib/import/ai";
import { MAX_CSV_BYTES } from "@/lib/import/csv";
import {
  createTemplateFromText,
  deleteImportDocument,
  MAX_PDF_BYTES,
  rebuildWithAi,
  uploadImportDocument,
} from "@/lib/import/documents";
import { createImport, discardImport, getImport, runImport } from "@/lib/import/imports";
import { TARGETS } from "@/lib/import/mapping";
import { requireWritableStudio } from "@/lib/session";
import { getStorage } from "@/lib/storage/server";

const pick = <T extends string>(list: readonly T[], value: FormDataEntryValue | null): T | null =>
  typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : null;

export async function uploadCsvAction(_: FormState, formData: FormData): Promise<FormState> {
  const { user, workspace } = await requireWritableStudio();
  const source = pick<ImportSource>(IMPORT_SOURCES, formData.get("source"));
  const kind = pick<ImportKind>(IMPORT_KINDS, formData.get("kind"));
  if (!source) return { fieldErrors: { source: "Choose where the file comes from." } };
  if (!kind) return { fieldErrors: { kind: "Choose what the file holds." } };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { fieldErrors: { file: "Choose a CSV file." } };
  }
  if (file.size > MAX_CSV_BYTES) {
    return {
      fieldErrors: { file: "The file is larger than 2 MB. Split it and import each part." },
    };
  }
  const created = await createImport(getDb(), workspace.id, user.id, {
    source,
    kind,
    fileName: file.name,
    bytes: new Uint8Array(await file.arrayBuffer()),
  });
  if (!created.ok) {
    return { fieldErrors: { file: created.error } };
  }
  redirect(`/app/import/${created.value.id}`);
}

export async function runImportAction(
  importId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user, workspace } = await requireWritableStudio();
  const db = getDb();
  const current = await getImport(db, workspace.id, importId);
  if (!current) return { error: "Import not found." };
  const mapping: Record<string, unknown> = {};
  const toIndex = (v: FormDataEntryValue) =>
    typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v;
  for (const target of TARGETS[current.kind]) {
    const values = formData.getAll(`map_${target.key}`).filter((v) => v !== "");
    mapping[target.key] = target.multi
      ? values.map(toIndex)
      : values.length
        ? toIndex(values[0]!)
        : null;
  }
  const result = await runImport(db, workspace.id, user.id, importId, {
    mapping,
    dateOrder: formData.get("dateOrder"),
  });
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

export async function discardImportAction(importId: string): Promise<FormState> {
  const { workspace } = await requireWritableStudio();
  await discardImport(getDb(), workspace.id, importId);
  redirect("/app/import");
}

export async function uploadPdfAction(_: FormState, formData: FormData): Promise<FormState> {
  const { user, workspace } = await requireWritableStudio();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { fieldErrors: { file: "Choose a PDF." } };
  if (file.size > MAX_PDF_BYTES) return { fieldErrors: { file: "The PDF is larger than 10 MB." } };
  const clientId = formData.get("clientId");
  const result = await uploadImportDocument(getDb(), getStorage(), workspace.id, user.id, {
    kind: formData.get("kind"),
    clientId: typeof clientId === "string" && clientId ? clientId : null,
    name: file.name,
    bytes: new Uint8Array(await file.arrayBuffer()),
  });
  if (!result.ok) return { fieldErrors: { file: result.error } };
  refresh();
  return null;
}

export async function manualTemplateAction(documentId: string): Promise<FormState> {
  const { workspace } = await requireWritableStudio();
  const result = await createTemplateFromText(getDb(), workspace.id, documentId);
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

export async function aiTemplateAction(documentId: string): Promise<FormState> {
  const { workspace } = await requireWritableStudio();
  const ai = aiFromEnv();
  if (!ai)
    return {
      error: "AI isn't set up on this server. Use “Make a template from the text” instead.",
    };
  const result = await rebuildWithAi(getDb(), ai, workspace.id, documentId);
  refresh();
  return result.ok ? null : { error: result.error };
}

export async function deleteDocumentAction(documentId: string): Promise<FormState> {
  const { workspace } = await requireWritableStudio();
  await deleteImportDocument(getDb(), getStorage(), workspace.id, documentId);
  refresh();
  return null;
}

export async function updateContractTemplateAction(
  templateId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { workspace } = await requireWritableStudio();
  const parsed = contractTemplateSchema.safeParse({
    name: formData.get("name"),
    body: formData.get("body"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const saved = await updateContractTemplate(getDb(), workspace.id, templateId, parsed.data);
  if (!saved) return { error: "Template not found." };
  refresh();
  return null;
}

export async function deleteContractTemplateAction(templateId: string): Promise<FormState> {
  const { workspace } = await requireWritableStudio();
  await deleteContractTemplate(getDb(), workspace.id, templateId);
  redirect("/app/import");
}

export async function addPhotographyStarterAction(): Promise<FormState> {
  const { workspace } = await requireWritableStudio();
  const template = await addPhotographyStarter(getDb(), workspace.id);
  redirect(`/app/templates/${template.id}`);
}
