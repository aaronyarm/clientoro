import { inAppBody, TEMPLATE_NAME } from "@/lib/templates/photography-contract";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { contractTemplates } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { isUuid } from "@/lib/crm/validation";

export const MAX_TEMPLATE_BODY = 50_000;

export const contractTemplateSchema = z.object({
  name: z.string().trim().min(1, "Give the template a name.").max(120),
  body: z
    .string()
    .trim()
    .min(1, "Write the contract text.")
    .max(MAX_TEMPLATE_BODY, "Keep the text under 50,000 characters."),
});
export type ContractTemplateInput = z.output<typeof contractTemplateSchema>;

export function listContractTemplates(db: AnyDb, workspaceId: string) {
  return db
    .select()
    .from(contractTemplates)
    .where(eq(contractTemplates.workspaceId, workspaceId))
    .orderBy(asc(contractTemplates.name));
}

export async function getContractTemplate(db: AnyDb, workspaceId: string, templateId: string) {
  if (!isUuid(templateId)) return null;
  const [row] = await db
    .select()
    .from(contractTemplates)
    .where(
      and(eq(contractTemplates.workspaceId, workspaceId), eq(contractTemplates.id, templateId)),
    );
  return row ?? null;
}

export async function createContractTemplate(
  db: AnyDb,
  workspaceId: string,
  input: ContractTemplateInput,
) {
  const [row] = await db
    .insert(contractTemplates)
    .values({ workspaceId, ...input })
    .returning();
  return row!;
}

export async function updateContractTemplate(
  db: AnyDb,
  workspaceId: string,
  templateId: string,
  input: ContractTemplateInput,
) {
  if (!isUuid(templateId)) return null;
  const [row] = await db
    .update(contractTemplates)
    .set(input)
    .where(
      and(eq(contractTemplates.workspaceId, workspaceId), eq(contractTemplates.id, templateId)),
    )
    .returning();
  return row ?? null;
}

export async function deleteContractTemplate(db: AnyDb, workspaceId: string, templateId: string) {
  if (!isUuid(templateId)) return;
  await db
    .delete(contractTemplates)
    .where(
      and(eq(contractTemplates.workspaceId, workspaceId), eq(contractTemplates.id, templateId)),
    );
}

/** Adds the free photography contract as one of the studio's templates. */
export async function addPhotographyStarter(db: AnyDb, workspaceId: string) {
  return createContractTemplate(db, workspaceId, {
    name: TEMPLATE_NAME,
    body: inAppBody(),
  });
}
