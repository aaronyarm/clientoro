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

export const invoiceInputSchema = z
  .object({
    title: z.string().trim().min(1, "Enter a title.").max(200),
    message: optionalText(5000),
    depositPercent: z.coerce
      .number()
      .int("Use a whole number.")
      .min(0, "Use 0 for one payment in full.")
      .max(99, "Use 99 or less."),
    balanceDueOn: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .pipe(z.iso.date("Use a date like 2027-06-14.").nullable())
      .nullable()
      .optional()
      .transform((v) => v ?? null),
    lateFeeAmount: z.number().int().positive().nullable(),
    lateFeeAfterDays: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : Number(v)))
      .pipe(z.number().int("Use a whole number of days.").min(1).max(365).nullable())
      .nullable()
      .optional()
      .transform((v) => v ?? null),
  })
  .refine((v) => (v.lateFeeAmount === null) === (v.lateFeeAfterDays === null), {
    path: ["lateFeeAfterDays"],
    message: "Set both the late fee and the number of days, or neither.",
  });
export type InvoiceInput = z.output<typeof invoiceInputSchema>;
