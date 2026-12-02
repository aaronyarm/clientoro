import { and, asc, desc, eq, gt, ne, notInArray } from "drizzle-orm";
import { bookingLinks, bookings, contracts, formRequests, projects, proposals } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { listInvoicesForProject } from "@/lib/billing/invoices";
import { isUuid } from "@/lib/crm/validation";
import type { PortalAccess } from "./access";

/*
 * Everything here is scoped by the workspace and client of the portal token.
 * A project id from the URL is only ever a filter inside that scope.
 */

export async function listPortalProjects(db: AnyDb, access: PortalAccess) {
  return db
    .select({
      id: projects.id,
      title: projects.title,
      stage: projects.stage,
      eventDate: projects.eventDate,
    })
    .from(projects)
    .where(
      and(
        eq(projects.workspaceId, access.workspaceId),
        eq(projects.clientId, access.clientId),
        ne(projects.stage, "archived"),
      ),
    )
    .orderBy(desc(projects.createdAt))
    .limit(100);
}

export async function getPortalProject(db: AnyDb, access: PortalAccess, projectId: string) {
  if (!isUuid(projectId)) return null;
  const [project] = await db
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.workspaceId, access.workspaceId),
        eq(projects.clientId, access.clientId),
        eq(projects.id, projectId),
        // Archived projects are hidden from the list, so they don't open by URL either.
        ne(projects.stage, "archived"),
      ),
    );
  return project ?? null;
}

/** Upcoming confirmed bookings for the client, optionally for one project. */
export async function listPortalBookings(
  db: AnyDb,
  access: PortalAccess,
  options: { projectId?: string; now?: Date } = {},
) {
  const conditions = [
    eq(bookings.workspaceId, access.workspaceId),
    eq(bookings.clientId, access.clientId),
    eq(bookings.status, "confirmed"),
    gt(bookings.endsAt, options.now ?? new Date()),
  ];
  if (options.projectId) conditions.push(eq(bookings.projectId, options.projectId));
  return db
    .select({
      id: bookings.id,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      title: bookingLinks.title,
      location: bookingLinks.location,
      timezone: bookingLinks.timezone,
      projectId: bookings.projectId,
    })
    .from(bookings)
    .innerJoin(
      bookingLinks,
      and(
        eq(bookingLinks.workspaceId, bookings.workspaceId),
        eq(bookingLinks.id, bookings.bookingLinkId),
      ),
    )
    .where(and(...conditions))
    .orderBy(asc(bookings.startsAt))
    .limit(20);
}

export type PortalDocument = {
  id: string;
  kind: "Proposal" | "Contract" | "Invoice" | "Questionnaire";
  title: string;
  status: string;
  href: string;
  amount?: { total: number; paid: number; currency: string };
  at: Date;
};

/**
 * The documents a client may see on a project: anything sent, never drafts.
 * Each links to its own private page, which works on its own token.
 */
export async function listPortalDocuments(
  db: AnyDb,
  access: PortalAccess,
  projectId: string,
): Promise<PortalDocument[]> {
  const ws = access.workspaceId;
  const [proposalRows, contractRows, invoiceRows, requestRows] = await Promise.all([
    db
      .select({
        id: proposals.id,
        title: proposals.title,
        status: proposals.status,
        token: proposals.token,
        at: proposals.createdAt,
      })
      .from(proposals)
      .where(
        and(
          eq(proposals.workspaceId, ws),
          eq(proposals.projectId, projectId),
          ne(proposals.status, "draft"),
        ),
      ),
    db
      .select({
        id: contracts.id,
        title: contracts.title,
        renderedTitle: contracts.renderedTitle,
        status: contracts.status,
        token: contracts.token,
        at: contracts.createdAt,
      })
      .from(contracts)
      .where(
        and(
          eq(contracts.workspaceId, ws),
          eq(contracts.projectId, projectId),
          notInArray(contracts.status, ["draft", "void"]),
        ),
      ),
    listInvoicesForProject(db, ws, projectId),
    db
      .select({
        id: formRequests.id,
        title: formRequests.title,
        status: formRequests.status,
        token: formRequests.token,
        at: formRequests.sentAt,
      })
      .from(formRequests)
      .where(and(eq(formRequests.workspaceId, ws), eq(formRequests.projectId, projectId))),
  ]);
  return [
    ...proposalRows.map((p) => ({
      id: p.id,
      kind: "Proposal" as const,
      title: p.title,
      status: p.status,
      href: `/p/proposal/${p.token}`,
      at: p.at,
    })),
    ...contractRows.map((c) => ({
      id: c.id,
      kind: "Contract" as const,
      title: c.renderedTitle ?? c.title,
      status: c.status,
      href: `/p/contract/${c.token}`,
      at: c.at,
    })),
    ...invoiceRows
      .filter(({ invoice }) => invoice.status !== "draft" && invoice.status !== "void")
      .map(({ invoice, total, paid }) => ({
        id: invoice.id,
        kind: "Invoice" as const,
        title: invoice.title,
        status: invoice.status,
        href: `/p/invoice/${invoice.token}`,
        amount: { total: Number(total), paid: Number(paid), currency: invoice.currency },
        at: invoice.createdAt,
      })),
    ...requestRows.map((r) => ({
      id: r.id,
      kind: "Questionnaire" as const,
      title: r.title,
      status: r.status,
      href: `/p/questionnaire/${r.token}`,
      at: r.at,
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
}
