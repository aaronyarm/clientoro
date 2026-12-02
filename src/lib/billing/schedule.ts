import type { InvoiceStatus, ScheduleStatus } from "@/db/schema";

export type ScheduleDraft = { label: string; amount: number; dueOn: string };

/**
 * Splits an invoice total (integer minor units) into a deposit and a balance.
 * The deposit is rounded down to a whole minor unit and the balance takes the
 * rest, so the parts always add up to the total exactly, in any currency.
 */
export function buildSchedule(input: {
  total: number;
  depositPercent: number;
  issuedOn: string;
  balanceDueOn: string | null;
}): { ok: true; items: ScheduleDraft[] } | { ok: false; error: string } {
  const { total, depositPercent, issuedOn } = input;
  if (!Number.isSafeInteger(total) || total <= 0) {
    return { ok: false, error: "Add at least one line with a price before sending." };
  }
  if (!Number.isInteger(depositPercent) || depositPercent < 0 || depositPercent > 99) {
    return { ok: false, error: "The deposit must be between 0 and 99 percent." };
  }
  const balanceDueOn = input.balanceDueOn ?? issuedOn;
  if (balanceDueOn < issuedOn) {
    return { ok: false, error: "The balance due date can't be before today." };
  }
  const deposit = Math.floor((total * depositPercent) / 100);
  if (deposit <= 0 || deposit >= total) {
    return { ok: true, items: [{ label: "Payment in full", amount: total, dueOn: balanceDueOn }] };
  }
  return {
    ok: true,
    items: [
      { label: "Deposit", amount: deposit, dueOn: issuedOn },
      { label: "Balance", amount: total - deposit, dueOn: balanceDueOn },
    ],
  };
}

/**
 * The status an invoice should have. Overdue wins over partial: a client who
 * paid the deposit but missed the balance date sees "overdue".
 */
export function invoiceStatusFor(input: {
  voided: boolean;
  total: number;
  paidTotal: number;
  items: { status: ScheduleStatus; dueOn: string }[];
  today: string;
}): InvoiceStatus {
  if (input.voided) return "void";
  if (input.total > 0 && input.paidTotal >= input.total) return "paid";
  if (input.items.some((item) => item.status === "due" && item.dueOn < input.today))
    return "overdue";
  if (input.paidTotal > 0) return "partial";
  return "sent";
}

/** Whole days from one plain date to another (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

export function formatInvoiceNumber(number: number | null): string {
  return number === null ? "Draft" : `INV-${String(number).padStart(4, "0")}`;
}
