import type { PortalDocument } from "@/lib/portal/data";
import { cn } from "@/lib/utils";

/** Document status in the client's words: what's waiting on them, and what's done. */
export function clientStatus(doc: Pick<PortalDocument, "kind" | "status">): {
  label: string;
  waiting: boolean;
} {
  switch (`${doc.kind}:${doc.status}`) {
    case "Proposal:sent":
      return { label: "Waiting for you", waiting: true };
    case "Proposal:accepted":
      return { label: "Accepted", waiting: false };
    case "Proposal:declined":
      return { label: "Declined", waiting: false };
    case "Proposal:expired":
      return { label: "Expired", waiting: false };
    case "Contract:sent":
      return { label: "To sign", waiting: true };
    case "Contract:signed":
      return { label: "Signed", waiting: false };
    case "Invoice:sent":
      return { label: "To pay", waiting: true };
    case "Invoice:partial":
      return { label: "Partly paid", waiting: true };
    case "Invoice:overdue":
      return { label: "Overdue", waiting: true };
    case "Invoice:paid":
      return { label: "Paid", waiting: false };
    case "Questionnaire:sent":
      return { label: "To answer", waiting: true };
    case "Questionnaire:completed":
      return { label: "Answered", waiting: false };
    default:
      return { label: doc.status, waiting: false };
  }
}

export function ClientStatus({ doc }: { doc: Pick<PortalDocument, "kind" | "status"> }) {
  const { label, waiting } = clientStatus(doc);
  return (
    <span className="inline-flex items-center gap-2 text-xs whitespace-nowrap">
      <span
        aria-hidden
        className={cn("inline-block size-2.5", waiting ? "bg-stage-inquiry" : "bg-stage-delivered")}
      />
      {label}
    </span>
  );
}
