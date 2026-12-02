import { and, asc, eq } from "drizzle-orm";
import { packages, workspaces } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { isUuid } from "@/lib/crm/validation";
import type { PackageInput } from "./validation";

export async function workspaceCurrency(db: AnyDb, workspaceId: string): Promise<string> {
  const [row] = await db
    .select({ currency: workspaces.currency })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  return row?.currency ?? "USD";
}

export function listPackages(db: AnyDb, workspaceId: string) {
  return db
    .select()
    .from(packages)
    .where(eq(packages.workspaceId, workspaceId))
    .orderBy(asc(packages.name));
}

export async function getPackage(db: AnyDb, workspaceId: string, packageId: string) {
  if (!isUuid(packageId)) return null;
  const [row] = await db
    .select()
    .from(packages)
    .where(and(eq(packages.workspaceId, workspaceId), eq(packages.id, packageId)));
  return row ?? null;
}

export async function createPackage(db: AnyDb, workspaceId: string, input: PackageInput) {
  const currency = await workspaceCurrency(db, workspaceId);
  const [row] = await db
    .insert(packages)
    .values({ workspaceId, currency, ...input })
    .returning();
  return row!;
}

export async function updatePackage(
  db: AnyDb,
  workspaceId: string,
  packageId: string,
  input: PackageInput,
) {
  if (!isUuid(packageId)) return null;
  const [row] = await db
    .update(packages)
    .set(input)
    .where(and(eq(packages.workspaceId, workspaceId), eq(packages.id, packageId)))
    .returning();
  return row ?? null;
}

/** Deleting a package keeps proposals intact: their lines hold their own copy. */
export async function deletePackage(db: AnyDb, workspaceId: string, packageId: string) {
  if (!isUuid(packageId)) return false;
  const rows = await db
    .delete(packages)
    .where(and(eq(packages.workspaceId, workspaceId), eq(packages.id, packageId)))
    .returning({ id: packages.id });
  return rows.length > 0;
}
