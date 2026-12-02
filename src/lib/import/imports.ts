import { and, desc, eq, sql } from "drizzle-orm";
import {
  clients,
  imports,
  notes,
  projects,
  DATE_ORDERS,
  type DateOrder,
  type Import,
  type ImportKind,
  type ImportMapping,
  type ImportRowResult,
  type ImportSource,
  type ProjectStage,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "@/lib/crm/activity";
import { isUuid } from "@/lib/crm/validation";
import { readCsv, type CsvError } from "./csv";
import {
  cell,
  checkMapping,
  guessMapping,
  looksLikeEmail,
  parseDate,
  parseStage,
  TARGETS,
} from "./mapping";

export const SOURCE_LABELS: Record<ImportSource, string> = {
  honeybook: "HoneyBook",
  dubsado: "Dubsado",
  other: "another tool",
};

const LIMITS = { name: 200, email: 320, phone: 50, address: 500, notes: 5000, title: 200 } as const;

type Upload = { source: ImportSource; kind: ImportKind; fileName: string; bytes: Uint8Array };

/** Step 1: reads the file and keeps its rows until the studio confirms the columns. */
export async function createImport(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  upload: Upload,
): Promise<{ ok: true; value: Import } | CsvError> {
  const parsed = readCsv(upload.bytes);
  if (!parsed.ok) return parsed;
  const [row] = await db
    .insert(imports)
    .values({
      workspaceId,
      createdBy: actorId,
      source: upload.source,
      kind: upload.kind,
      fileName: upload.fileName.slice(0, 200) || "import.csv",
      headers: parsed.headers,
      rows: parsed.rows,
      rowCount: parsed.rows.length,
      mapping: guessMapping(upload.kind, parsed.headers),
    })
    .returning();
  return { ok: true, value: row! };
}

export async function getImport(db: AnyDb, workspaceId: string, importId: string) {
  if (!isUuid(importId)) return null;
  const [row] = await db
    .select()
    .from(imports)
    .where(and(eq(imports.workspaceId, workspaceId), eq(imports.id, importId)));
  return row ?? null;
}

export function listImports(db: AnyDb, workspaceId: string, limit = 20) {
  return db
    .select({
      id: imports.id,
      source: imports.source,
      kind: imports.kind,
      fileName: imports.fileName,
      status: imports.status,
      rowCount: imports.rowCount,
      imported: imports.imported,
      skipped: imports.skipped,
      review: imports.review,
      createdAt: imports.createdAt,
    })
    .from(imports)
    .where(eq(imports.workspaceId, workspaceId))
    .orderBy(desc(imports.createdAt))
    .limit(limit);
}

/** Drops an import that was never run, with its stored rows. */
export async function discardImport(db: AnyDb, workspaceId: string, importId: string) {
  if (!isUuid(importId)) return;
  await db
    .delete(imports)
    .where(
      and(
        eq(imports.workspaceId, workspaceId),
        eq(imports.id, importId),
        eq(imports.status, "mapping"),
      ),
    );
}

export type RunResult = { ok: true; value: Import } | { ok: false; error: string };

/**
 * Step 2: imports every row with the confirmed columns. Claimed with a guarded
 * update, so a double submit runs once. The stored rows are deleted when it
 * ends; the report keeps only row numbers, outcomes and reasons.
 *
 * Imports write only client_created and project_created activity, which no
 * workflow listens to, so importing never emails anyone.
 */
export async function runImport(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  importId: string,
  input: { mapping: unknown; dateOrder: unknown },
): Promise<RunResult> {
  const current = await getImport(db, workspaceId, importId);
  if (!current) return { ok: false, error: "Import not found." };
  if (current.status !== "mapping") return { ok: false, error: "This import has already run." };
  const checked = checkMapping(current.kind, current.headers, input.mapping);
  if (!checked.ok) return checked;
  const dateOrder = (DATE_ORDERS as readonly unknown[]).includes(input.dateOrder)
    ? (input.dateOrder as DateOrder)
    : null;
  if (!dateOrder) return { ok: false, error: "Choose how dates are written in the file." };

  const [claimed] = await db
    .update(imports)
    .set({ status: "running", mapping: checked.mapping, dateOrder })
    .where(
      and(
        eq(imports.workspaceId, workspaceId),
        eq(imports.id, importId),
        eq(imports.status, "mapping"),
      ),
    )
    .returning();
  if (!claimed) return { ok: false, error: "This import has already run." };

  const ctx: RowContext = {
    db,
    workspaceId,
    actorId,
    source: claimed.source,
    headers: claimed.headers,
    mapping: checked.mapping,
    dateOrder,
    seenEmails: new Map(),
  };
  const report: ImportRowResult[] = [];
  try {
    const rows = claimed.rows ?? [];
    for (let i = 0; i < rows.length; i++) {
      const line = i + 2;
      // Rows of empty cells (",,,") are dropped without a report line; numbering still follows the file.
      if (rows[i]!.every((c) => !c)) continue;
      try {
        const result =
          claimed.kind === "contacts"
            ? await contactRow(ctx, rows[i]!)
            : await projectRow(ctx, rows[i]!);
        report.push({ row: line, ...result });
      } catch {
        // One bad row never stops the rest. The reason stays generic: no row data in the report.
        report.push({ row: line, outcome: "skipped", message: "This row couldn't be saved." });
      }
    }
  } catch (error) {
    const [failed] = await db
      .update(imports)
      .set({
        status: "failed",
        rows: null,
        report,
        error: error instanceof Error ? error.message.slice(0, 300) : "The import stopped.",
        finishedAt: new Date(),
      })
      .where(eq(imports.id, importId))
      .returning();
    return { ok: true, value: failed! };
  }
  const count = (o: ImportRowResult["outcome"]) => report.filter((r) => r.outcome === o).length;
  const [done] = await db
    .update(imports)
    .set({
      status: "done",
      rows: null,
      report,
      imported: count("imported"),
      skipped: count("skipped"),
      review: count("review"),
      finishedAt: new Date(),
    })
    .where(eq(imports.id, importId))
    .returning();
  return { ok: true, value: done! };
}

type RowContext = {
  db: AnyDb;
  workspaceId: string;
  actorId: string | null;
  source: ImportSource;
  headers: string[];
  mapping: ImportMapping;
  dateOrder: DateOrder;
  /** Emails seen earlier in this file (lower case) and the client they belong to. */
  seenEmails: Map<string, string>;
};

type RowOutcome = Omit<ImportRowResult, "row">;

function clip(value: string, max: number, problems: string[], what: string) {
  if (value.length <= max) return value;
  problems.push(`${what} was cut to ${max} characters`);
  return value.slice(0, max);
}

/** Notes columns become "Header: value" lines. */
function noteLines(ctx: RowContext, row: string[]): string[] {
  const index = ctx.mapping.notes;
  const list = Array.isArray(index) ? index : [];
  return list
    .map((i) => [ctx.headers[i] ?? "", row[i] ?? ""] as const)
    .filter(([, v]) => v)
    .map(([h, v]) => `${h}: ${v}`);
}

async function findClientByEmail(ctx: RowContext, email: string) {
  const known = ctx.seenEmails.get(email);
  if (known) return known;
  const [row] = await ctx.db
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.workspaceId, ctx.workspaceId), sql`lower(${clients.email}) = ${email}`))
    .limit(1);
  return row?.id ?? null;
}

/** All clients with this name (case-insensitive), at most two: enough to tell one from many. */
async function clientsNamed(ctx: RowContext, name: string) {
  return ctx.db
    .select({ id: clients.id })
    .from(clients)
    .where(
      and(
        eq(clients.workspaceId, ctx.workspaceId),
        sql`lower(${clients.name}) = ${name.toLowerCase()}`,
      ),
    )
    .limit(2);
}

async function findClientByName(ctx: RowContext, name: string) {
  const [row] = await ctx.db
    .select({ id: clients.id })
    .from(clients)
    .where(
      and(
        eq(clients.workspaceId, ctx.workspaceId),
        sql`lower(${clients.name}) = ${name.toLowerCase()}`,
        sql`${clients.email} is null`,
      ),
    )
    .limit(1);
  return row?.id ?? null;
}

async function insertClient(
  ctx: RowContext,
  values: {
    name: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    notes: string | null;
  },
) {
  return ctx.db.transaction(async (tx) => {
    const [client] = await tx
      .insert(clients)
      .values({ workspaceId: ctx.workspaceId, ...values })
      .returning({ id: clients.id, name: clients.name });
    await recordActivity(tx, ctx.workspaceId, {
      clientId: client!.id,
      actorId: ctx.actorId,
      kind: "client_created",
      data: { name: client!.name, importedFrom: ctx.source },
    });
    if (values.email) ctx.seenEmails.set(values.email, client!.id);
    return client!.id;
  });
}

async function contactRow(ctx: RowContext, row: string[]): Promise<RowOutcome> {
  const problems: string[] = [];
  const rawEmail = cell(row, ctx.mapping, "email").toLowerCase();
  let email: string | null = null;
  if (rawEmail) {
    if (looksLikeEmail(rawEmail)) email = rawEmail;
    else problems.push("the email isn't valid and was left out");
  }
  let name =
    cell(row, ctx.mapping, "name") ||
    [cell(row, ctx.mapping, "firstName"), cell(row, ctx.mapping, "lastName")]
      .filter(Boolean)
      .join(" ");
  if (!name && email) {
    name = email;
    problems.push("no name, so the email is used as the name");
  }
  if (!name) return { outcome: "skipped", message: "No name or email in this row." };

  if (email) {
    const existing = await findClientByEmail(ctx, email);
    if (existing) {
      return {
        outcome: "skipped",
        message: "A client with this email already exists.",
        clientId: existing,
      };
    }
  } else {
    const existing = await findClientByName(ctx, name);
    if (existing) {
      return {
        outcome: "skipped",
        message: "A client with this name and no email already exists.",
        clientId: existing,
      };
    }
  }

  const lines = noteLines(ctx, row);
  const rawDate = cell(row, ctx.mapping, "eventDate");
  if (rawDate) {
    const date = parseDate(rawDate, ctx.dateOrder);
    if (date) lines.unshift(`Event date: ${date}`);
    else {
      lines.unshift(`Event date (as written): ${rawDate}`);
      problems.push("the event date couldn't be read; it's in the notes as written");
    }
  }
  lines.push(`Imported from ${SOURCE_LABELS[ctx.source]}.`);

  const clientId = await insertClient(ctx, {
    name: clip(name, LIMITS.name, problems, "The name"),
    email: email && email.length <= LIMITS.email ? email : null,
    phone: clip(cell(row, ctx.mapping, "phone"), LIMITS.phone, problems, "The phone") || null,
    address:
      clip(cell(row, ctx.mapping, "address"), LIMITS.address, problems, "The address") || null,
    notes: clip(lines.join("\n"), LIMITS.notes, problems, "The notes"),
  });
  if (problems.length) {
    return { outcome: "review", message: `Imported, but ${problems.join("; ")}.`, clientId };
  }
  return { outcome: "imported", message: "Imported.", clientId };
}

async function projectRow(ctx: RowContext, row: string[]): Promise<RowOutcome> {
  const problems: string[] = [];
  const rawEmail = cell(row, ctx.mapping, "clientEmail").toLowerCase();
  const email = rawEmail && looksLikeEmail(rawEmail) ? rawEmail : null;
  if (rawEmail && !email) problems.push("the client email isn't valid and was left out");
  const clientName = cell(row, ctx.mapping, "clientName");
  if (!email && !clientName)
    return { outcome: "skipped", message: "No client name or email in this row." };

  let clientId = email ? await findClientByEmail(ctx, email) : null;
  if (!clientId && !email && clientName) {
    // No email: use the one client with this name. Several with the same name: don't guess.
    const named = await clientsNamed(ctx, clientName);
    if (named.length === 1) clientId = named[0]!.id;
    else if (named.length > 1) {
      problems.push(
        "more than one client has this name, so a new client was added; merge by hand if needed",
      );
    }
  }
  let newClient = false;
  if (!clientId) {
    clientId = await insertClient(ctx, {
      name: clip(clientName || email!, LIMITS.name, problems, "The client name"),
      email,
      phone: null,
      address: null,
      notes: `Imported from ${SOURCE_LABELS[ctx.source]} with a project.`,
    });
    newClient = true;
  }

  const title = clip(
    cell(row, ctx.mapping, "title") || `Project for ${clientName || email}`,
    LIMITS.title,
    problems,
    "The project name",
  );
  const rawDate = cell(row, ctx.mapping, "eventDate");
  const eventDate = rawDate ? parseDate(rawDate, ctx.dateOrder) : null;
  if (rawDate && !eventDate) problems.push("the date couldn't be read and was left out");

  const rawStage = cell(row, ctx.mapping, "stage");
  let stage: ProjectStage = "inquiry";
  if (rawStage) {
    const parsed = parseStage(rawStage);
    if (parsed) stage = parsed;
    else problems.push("the stage isn't one Clientoro knows, so it starts as an inquiry");
  }

  if (!newClient) {
    const [same] = await ctx.db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.workspaceId, ctx.workspaceId),
          eq(projects.clientId, clientId),
          sql`lower(${projects.title}) = ${title.toLowerCase()}`,
          eventDate ? eq(projects.eventDate, eventDate) : sql`${projects.eventDate} is null`,
        ),
      )
      .limit(1);
    if (same) {
      return {
        outcome: "skipped",
        message: "This client already has a project with this name and date.",
        clientId,
        projectId: same.id,
      };
    }
  }

  const lines = noteLines(ctx, row);
  const total = cell(row, ctx.mapping, "total");
  const paid = cell(row, ctx.mapping, "paid");
  if (total || paid) {
    // Kept exactly as written: the file's currency may not be the studio's.
    lines.unshift(
      [total && `Total: ${total.slice(0, 40)}`, paid && `Paid: ${paid.slice(0, 40)}`]
        .filter(Boolean)
        .join(", ") +
        ". Invoices and payments are not imported; create an invoice here for anything still owed.",
    );
    problems.push("totals are in a note; invoices and payments were not imported");
  }

  const projectId = await ctx.db.transaction(async (tx) => {
    const [project] = await tx
      .insert(projects)
      .values({ workspaceId: ctx.workspaceId, clientId: clientId!, title, eventDate, stage })
      .returning({ id: projects.id });
    await recordActivity(tx, ctx.workspaceId, {
      clientId: clientId!,
      projectId: project!.id,
      actorId: ctx.actorId,
      kind: "project_created",
      data: { title, stage, importedFrom: ctx.source },
    });
    if (lines.length) {
      await tx.insert(notes).values({
        workspaceId: ctx.workspaceId,
        clientId: clientId!,
        projectId: project!.id,
        source: `${SOURCE_LABELS[ctx.source]} import`,
        body: lines.join("\n").slice(0, 10000),
      });
    }
    return project!.id;
  });
  if (problems.length) {
    return {
      outcome: "review",
      message: `Imported, but ${problems.join("; ")}.`,
      clientId,
      projectId,
    };
  }
  return { outcome: "imported", message: "Imported.", clientId, projectId };
}

export { TARGETS };
