import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

const optionalDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.iso.date("Use a date like 2027-06-14.").nullable())
  .nullable()
  .optional()
  .transform((v) => v ?? null);

export const packageInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a package name.").max(200),
  description: optionalText(2000),
  priceAmount: z.number().int().min(0),
});
export type PackageInput = z.output<typeof packageInputSchema>;

export const proposalInputSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(200),
  message: optionalText(5000),
  expiresOn: optionalDate,
});
export type ProposalInput = z.output<typeof proposalInputSchema>;

export const lineInputSchema = z.object({
  description: z.string().trim().min(1, "Describe the line.").max(300),
  details: optionalText(2000),
  quantity: z.coerce.number().int("Use a whole number.").min(1, "At least 1.").max(999),
  unitAmount: z.number().int().min(0),
});
export type LineInput = z.output<typeof lineInputSchema>;

export const contractInputSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(200),
  body: z
    .string()
    .trim()
    .min(1, "Write the contract.")
    .max(50_000, "Keep the contract under 50,000 characters."),
  proposalId: z
    .string()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.uuid().nullable())
    .nullable()
    .optional()
    .transform((v) => v ?? null),
});
export type ContractInput = z.output<typeof contractInputSchema>;

export const signInputSchema = z
  .object({
    signerName: z.string().trim().min(1, "Type your full name.").max(200),
    method: z.enum(["typed", "drawn"]),
    signatureImage: z.string().max(400_000).optional(),
    consent: z.literal(true, { error: "Tick the box to agree to sign electronically." }),
  })
  .refine((v) => v.method === "typed" || Boolean(v.signatureImage), {
    path: ["signatureImage"],
    message: "Draw your signature in the box.",
  });
