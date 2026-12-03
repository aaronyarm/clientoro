import {
  and,
  desc,
  eq,
  getTableColumns,
  getTableName,
  inArray,
  isNotNull,
  isNull,
} from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { zipSync, strToU8 } from "fflate";
import {
  activityEvents,
  auditLog,
  subscriptions,
  bookingLinks,
  bookings,
  clients,
  contracts,
  contractTemplates,
  formRequests,
  forms,
  formSubmissions,
  importDocuments,
  imports,
  invoiceLines,
  invoices,
  messages,
  notes,
  packages,
  paymentScheduleItems,
  payments,
  projectFiles,
  projects,
  proposalLines,
  proposals,
  signatureEvents,
  users,
  workflowRuns,
  workflows,
  workspaceMembers,
  workspaces,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import type { Storage } from "@/lib/storage";

/**
 * A studio's data export (GDPR access and portability): one zip with
 * data.json, a manifest of every file, and the files themselves.
 *
 * Columns are listed per table by what to leave out. Never exported: live
 * public link tokens, hashed sender fingerprints, password hashes, sessions,
 * OAuth and Stripe secrets (their tables are not in this list at all), portal
 * link hashes and raw Stripe events. A test fails if a column whose name looks
 * secret is neither omitted nor explicitly kept.
 */

export const EXPORT_FORMAT = "clientoro-export/1";

/**
 * The zip is built in memory in the web process, so file bytes stop here.
 * Larger exports list the rest as skipped. Files are stored uncompressed
 * (PDFs and images barely shrink), which keeps building the zip fast.
 */
export const MAX_EXPORT_FILE_BYTES = 200 * 1024 * 1024;

type Spec = { name: string; table: PgTable; omit?: string[]; keep?: string[] };

/** Every workspace-scoped table that holds the studio's own data. */
export const EXPORT_TABLES: Spec[] = [
  { name: "clients", table: clients },
  { name: "projects", table: projects },
  { name: "notes", table: notes },
  { name: "activity", table: activityEvents },
  { name: "packages", table: packages },
  { name: "proposals", table: proposals, omit: ["token"] },
  { name: "proposal_lines", table: proposalLines },
  { name: "contract_templates", table: contractTemplates },
  {
    name: "contracts",
    table: contracts,
    omit: ["token"],
    keep: ["documentHash", "signedPdfKey", "signedPdfSha256"],
  },
  { name: "signature_events", table: signatureEvents, keep: ["documentHash", "pdfSha256"] },
  { name: "invoices", table: invoices, omit: ["token"] },
  { name: "invoice_lines", table: invoiceLines },
  { name: "payment_schedule_items", table: paymentScheduleItems },
  { name: "payments", table: payments },
  { name: "forms", table: forms, omit: ["token"] },
  { name: "form_requests", table: formRequests, omit: ["token"] },
  { name: "form_submissions", table: formSubmissions, omit: ["senderHash"] },
  { name: "booking_links", table: bookingLinks, omit: ["token"] },
  { name: "bookings", table: bookings, omit: ["senderHash"] },
  { name: "project_files", table: projectFiles, keep: ["storageKey"] },
  { name: "messages", table: messages },
  { name: "workflows", table: workflows, keep: ["templateKey"] },
  { name: "workflow_runs", table: workflowRuns },
  // Stored CSV rows are cleared when an import runs; drafts still hold them.
  { name: "imports", table: imports, omit: ["rows"] },
  { name: "import_documents", table: importDocuments, keep: ["storageKey"] },
  { name: "audit_log", table: auditLog },
  // The studio's own subscription record: plan, status and the provider's ids
  // (identifiers, not credentials; they let the studio match Polar receipts).
  { name: "subscriptions", table: subscriptions },
];

export function exportedColumns(spec: Spec) {
  const omit = new Set(spec.omit ?? []);
  return Object.fromEntries(
    Object.entries(getTableColumns(spec.table)).filter(([key]) => !omit.has(key)),
  );
}

type FileEntry = {
  path: string;
  kind: "project_file" | "signed_contract" | "import_document";
  id: string;
  name: string;
  size: number | null;
  status: "included" | "missing" | "skipped_too_large";
};

const EXTENSION = /\.([a-z0-9]{1,8})$/i;
const safeExtension = (name: string, fallback: string) =>
  (EXTENSION.exec(name)?.[1] ?? fallback).toLowerCase();

export type WorkspaceExport = {
  zip: Uint8Array;
  fileName: string;
  counts: Record<string, number>;
  files: { included: number; missing: number; skipped: number };
};

export async function exportWorkspace(
  db: AnyDb,
  storage: Storage,
  workspaceId: string,
  options: { actorId: string | null; now?: Date; maxFileBytes?: number },
): Promise<WorkspaceExport> {
  const now = options.now ?? new Date();
  const maxBytes = options.maxFileBytes ?? MAX_EXPORT_FILE_BYTES;

  const [workspace] = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      slug: workspaces.slug,
      timezone: workspaces.timezone,
      currency: workspaces.currency,
      country: workspaces.country,
      taxLabel: workspaces.taxLabel,
      taxId: workspaces.taxId,
      plan: workspaces.plan,
      createdAt: workspaces.createdAt,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  if (!workspace) throw new Error("Workspace not found");

  const members = await db
    .select({
      userId: workspaceMembers.userId,
      role: workspaceMembers.role,
      name: users.name,
      email: users.email,
      joinedAt: workspaceMembers.createdAt,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .where(eq(workspaceMembers.workspaceId, workspaceId));

  const tables: Record<string, unknown[]> = {};
  for (const spec of EXPORT_TABLES) {
    const columns = getTableColumns(spec.table) as Record<string, unknown>;
    const scope = columns.workspaceId as Parameters<typeof eq>[0];
    tables[spec.name] = await db
      .select(exportedColumns(spec) as never)
      .from(spec.table)
      .where(eq(scope, workspaceId));
  }

  // Files: only keys read from this workspace's own rows.
  const files: FileEntry[] = [];
  const zipEntries: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};
  let total = 0;
  const addFile = async (entry: Omit<FileEntry, "status">, key: string) => {
    if (entry.size !== null && total + entry.size > maxBytes) {
      files.push({ ...entry, status: "skipped_too_large" });
      return;
    }
    const bytes = await storage.get(key);
    if (!bytes) {
      files.push({ ...entry, status: "missing" });
      return;
    }
    if (total + bytes.byteLength > maxBytes) {
      files.push({ ...entry, size: bytes.byteLength, status: "skipped_too_large" });
      return;
    }
    total += bytes.byteLength;
    zipEntries[entry.path] = [bytes, { level: 0 }];
    files.push({ ...entry, size: bytes.byteLength, status: "included" });
  };

  const fileRows = await db
    .select({
      id: projectFiles.id,
      name: projectFiles.name,
      size: projectFiles.size,
      key: projectFiles.storageKey,
    })
    .from(projectFiles)
    .where(and(eq(projectFiles.workspaceId, workspaceId), isNull(projectFiles.deletedAt)));
  for (const f of fileRows) {
    await addFile(
      {
        path: `files/project-files/${f.id}.${safeExtension(f.name, "bin")}`,
        kind: "project_file",
        id: f.id,
        name: f.name,
        size: f.size,
      },
      f.key,
    );
  }
  const signed = await db
    .select({ id: contracts.id, title: contracts.renderedTitle, key: contracts.signedPdfKey })
    .from(contracts)
    .where(and(eq(contracts.workspaceId, workspaceId), isNotNull(contracts.signedPdfKey)));
  for (const c of signed) {
    await addFile(
      {
        path: `files/signed-contracts/${c.id}.pdf`,
        kind: "signed_contract",
        id: c.id,
        name: c.title ?? "Signed contract",
        size: null,
      },
      c.key!,
    );
  }
  const docs = await db
    .select({
      id: importDocuments.id,
      name: importDocuments.name,
      size: importDocuments.size,
      key: importDocuments.storageKey,
    })
    .from(importDocuments)
    .where(eq(importDocuments.workspaceId, workspaceId));
  for (const d of docs) {
    await addFile(
      {
        path: `files/imported-documents/${d.id}.pdf`,
        kind: "import_document",
        id: d.id,
        name: d.name,
        size: d.size,
      },
      d.key,
    );
  }

  const counts = Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length]));
  const data = {
    format: EXPORT_FORMAT,
    exportedAt: now.toISOString(),
    workspace,
    members,
    notes: [
      "Money is in minor units (cents, pence) with an ISO 4217 currency code.",
      "Public link tokens, passwords, sessions and payment or calendar secrets are not included.",
      "Files are listed in manifest.json; each one is named by its id.",
    ],
    ...tables,
  };
  const manifest = {
    format: EXPORT_FORMAT,
    exportedAt: now.toISOString(),
    files,
    maxFileBytes: maxBytes,
  };

  zipEntries["data.json"] = strToU8(JSON.stringify(data, null, 2));
  zipEntries["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
  zipEntries["README.txt"] = strToU8(
    [
      `Clientoro export of ${workspace.name}, ${now.toISOString()}.`,
      "",
      "data.json    every record, grouped by table",
      "manifest.json every file, with its original name and whether it is included",
      "files/       project files, signed contract PDFs and imported PDFs, named by id",
      "",
    ].join("\n"),
  );

  const zip = zipSync(zipEntries, { level: 6, mtime: now });
  const summary = {
    included: files.filter((f) => f.status === "included").length,
    missing: files.filter((f) => f.status === "missing").length,
    skipped: files.filter((f) => f.status === "skipped_too_large").length,
  };
  await db.insert(auditLog).values({
    workspaceId,
    actorId: options.actorId,
    kind: "workspace_exported",
    data: { counts, files: summary, bytes: zip.byteLength },
  });

  const day = now.toISOString().slice(0, 10);
  return { zip, fileName: `clientoro-export-${workspace.slug}-${day}.zip`, counts, files: summary };
}

/** Recent exports, newest first, for the export page. */
export async function listExports(db: AnyDb, workspaceId: string) {
  return db
    .select({
      id: auditLog.id,
      createdAt: auditLog.createdAt,
      data: auditLog.data,
      actor: users.name,
    })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .where(
      and(eq(auditLog.workspaceId, workspaceId), inArray(auditLog.kind, ["workspace_exported"])),
    )
    .orderBy(desc(auditLog.createdAt))
    .limit(10);
}

export const exportTableNames = () => EXPORT_TABLES.map((s) => getTableName(s.table));
