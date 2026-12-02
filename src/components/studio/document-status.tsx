import type { ContractStatus, InvoiceStatus, ProposalStatus } from "@/db/schema";

type QuestionnaireStatus = "completed";
import { cn } from "@/lib/utils";

type Status = ProposalStatus | ContractStatus | InvoiceStatus | QuestionnaireStatus;

const LABELS: Record<Status, string> = {
  draft: "Draft",
  sent: "Sent",
  accepted: "Accepted",
  declined: "Declined",
  expired: "Expired",
  signed: "Signed",
  void: "Void",
  partial: "Deposit paid",
  paid: "Paid",
  overdue: "Overdue",
  completed: "Answered",
};

// Square swatches from the Fuji morning palette: dawn for drafts, dusk for done.
const SWATCH: Record<Status, string> = {
  draft: "bg-background ring-1 ring-indigo/30 ring-inset",
  sent: "bg-peach",
  accepted: "bg-dusk-blue",
  declined: "bg-mauve",
  expired: "bg-mauve",
  signed: "bg-indigo",
  void: "bg-mauve",
  partial: "bg-dusk-blue",
  paid: "bg-indigo",
  overdue: "bg-destructive",
  completed: "bg-indigo",
};

export function DocumentStatus({ status, className }: { status: Status; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-xs whitespace-nowrap", className)}>
      <span aria-hidden className={cn("inline-block size-2.5", SWATCH[status])} />
      {LABELS[status]}
    </span>
  );
}
