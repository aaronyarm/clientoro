import { z } from "zod";
import { PROJECT_STAGES, PROJECT_STATUSES } from "@/db/schema";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const uuidSchema = z.uuid();

export function isUuid(value: unknown): value is string {
  return uuidSchema.safeParse(value).success;
}

export const clientInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(200, "Keep the name under 200 characters."),
  email: z
    .string()
    .trim()
    .max(320)
    .transform((v) => v.toLowerCase())
    .pipe(z.union([z.literal(""), z.email("Enter a valid email address.")]))
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  phone: optionalText(50),
  address: optionalText(500),
  notes: optionalText(5000),
});
export type ClientInput = z.output<typeof clientInputSchema>;

const eventDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.iso.date("Use a date like 2027-06-14.").nullable())
  .nullable()
  .optional()
  .transform((v) => v ?? null);

export const projectInputSchema = z.object({
  title: z.string().trim().min(1, "Enter a project title.").max(200),
  eventDate,
  stage: z.enum(PROJECT_STAGES).default("inquiry"),
  status: z.enum(PROJECT_STATUSES).default("active"),
});
export type ProjectInput = z.output<typeof projectInputSchema>;

export const projectUpdateSchema = projectInputSchema.omit({ stage: true });
export type ProjectUpdate = z.output<typeof projectUpdateSchema>;

export const noteInputSchema = z.object({
  body: z.string().trim().min(1, "Write something first.").max(10000),
});

export const inquiryInputSchema = z.object({
  clientName: clientInputSchema.shape.name,
  email: clientInputSchema.shape.email,
  phone: clientInputSchema.shape.phone,
  title: projectInputSchema.shape.title,
  eventDate,
  message: optionalText(10000),
});
export type InquiryInput = z.output<typeof inquiryInputSchema>;

/** Turns a ZodError into one message per field, for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
