import {
  AlarmClock,
  ArrowRight,
  Ban,
  BadgeDollarSign,
  CalendarCheck,
  CalendarX,
  KeyRound,
  KeySquare,
  MessageSquare,
  MessageSquareReply,
  Paperclip,
  ClipboardCheck,
  ClipboardList,
  Inbox,
  CircleAlert,
  ReceiptText,
  Check,
  FileSignature,
  FileText,
  FolderPlus,
  PenLine,
  PencilLine,
  StickyNote,
  UserPlus,
  X,
} from "lucide-react";
import Link from "next/link";
import type { ActivityItem } from "@/lib/crm/activity";
import { isProjectStage, STAGE_LABELS } from "@/lib/crm/stages";
import { formatTimestamp } from "@/lib/format";
import { formatMoney } from "@/lib/money";

const ICONS = {
  client_created: UserPlus,
  client_updated: PencilLine,
  project_created: FolderPlus,
  project_updated: PencilLine,
  stage_changed: ArrowRight,
  note_added: StickyNote,
  proposal_sent: FileText,
  proposal_accepted: Check,
  proposal_declined: X,
  contract_sent: FileSignature,
  contract_signed: PenLine,
  contract_voided: Ban,
  invoice_sent: ReceiptText,
  invoice_voided: Ban,
  payment_received: BadgeDollarSign,
  payment_failed: CircleAlert,
  invoice_reminder_sent: AlarmClock,
  late_fee_added: ReceiptText,
  form_submitted: Inbox,
  questionnaire_sent: ClipboardList,
  questionnaire_completed: ClipboardCheck,
  booking_created: CalendarCheck,
  booking_cancelled: CalendarX,
  portal_link_sent: KeyRound,
  portal_access_revoked: KeySquare,
  message_sent: MessageSquareReply,
  message_received: MessageSquare,
  file_uploaded: Paperclip,
} as const;

function describe(item: ActivityItem, showContext: boolean, timeZone: string): string {
  const data = item.data as Record<string, unknown>;
  const title = item.projectTitle ?? (typeof data.title === "string" ? data.title : "project");
  const number = typeof data.number === "string" ? data.number : "";
  const label = typeof data.label === "string" ? data.label : "Payment";
  const amount =
    typeof data.amount === "number" && typeof data.currency === "string"
      ? formatMoney(data.amount, data.currency)
      : "a payment";
  switch (item.kind) {
    case "client_created":
      return showContext ? `${item.clientName} added as a client` : "Client added";
    case "client_updated":
      return showContext ? `${item.clientName}'s details updated` : "Client details updated";
    case "project_created":
      return `${title} created`;
    case "project_updated":
      return `${title} updated`;
    case "stage_changed": {
      const from = isProjectStage(data.from) ? STAGE_LABELS[data.from] : "?";
      const to = isProjectStage(data.to) ? STAGE_LABELS[data.to] : "?";
      return showContext ? `${title} moved to ${to}` : `Moved from ${from} to ${to}`;
    }
    case "note_added":
      return typeof data.excerpt === "string" ? `“${data.excerpt}”` : "Note added";
    case "proposal_sent":
      return showContext ? `Proposal sent for ${title}` : "Proposal sent";
    case "proposal_accepted":
      return showContext
        ? `${item.clientName} accepted the proposal for ${title}`
        : "Proposal accepted by the client";
    case "proposal_declined":
      return showContext
        ? `${item.clientName} declined the proposal for ${title}`
        : "Proposal declined by the client";
    case "contract_sent":
      return showContext ? `Contract sent for ${title}` : "Contract sent for signing";
    case "contract_signed": {
      const who = typeof data.signerName === "string" ? data.signerName : item.clientName;
      return showContext ? `${who} signed the contract for ${title}` : `Contract signed by ${who}`;
    }
    case "contract_voided":
      return "Contract voided";
    case "invoice_sent":
      return showContext ? `Invoice ${number} sent for ${title}` : `Invoice ${number} sent`;
    case "invoice_voided":
      return `Invoice ${number} voided`;
    case "payment_received":
      return data.unmatched
        ? `Extra payment of ${amount} received on ${number}; refund it in Stripe if it was a mistake`
        : showContext
          ? `${item.clientName} paid ${amount} on ${number}`
          : `${label} of ${amount} paid on ${number}`;
    case "payment_failed":
      return `${label} payment on ${number} failed`;
    case "invoice_reminder_sent":
      return data.overdue
        ? `Overdue reminder sent for ${number}`
        : `Payment reminder sent for ${number}`;
    case "late_fee_added":
      return `Late fee of ${amount} added to ${number}`;
    case "form_submitted": {
      const form = typeof data.formName === "string" ? data.formName : "form";
      return showContext
        ? `${item.clientName} sent the ${form}`
        : `${form} sent by ${item.clientName}`;
    }
    case "questionnaire_sent":
      return showContext ? `Questionnaire sent for ${title}` : `Questionnaire sent: ${data.title}`;
    case "questionnaire_completed":
      return showContext
        ? `${item.clientName} answered the questionnaire for ${title}`
        : `Questionnaire answered by ${item.clientName}`;
    case "booking_created": {
      const when =
        typeof data.startsAt === "string"
          ? new Intl.DateTimeFormat("en-US", {
              timeZone,
              weekday: "short",
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            }).format(new Date(data.startsAt))
          : "";
      return `${item.clientName} booked ${typeof data.title === "string" ? data.title : "a call"} for ${when}`;
    }
    case "booking_cancelled":
      return "Booking cancelled";
    case "portal_link_sent":
      return data.by === "client" ? "Client asked for a new portal link" : "Portal link sent";
    case "portal_access_revoked":
      return "Portal links turned off";
    case "message_sent":
      return "Message sent to the client";
    case "message_received":
      return "Message from the client";
    case "file_uploaded":
      return typeof data.name === "string"
        ? `${data.fromClient ? "Client shared" : "Shared"} ${data.name}`
        : "File shared";
    default:
      return "Updated";
  }
}

export function ActivityTimeline({
  items,
  timeZone,
  showContext = false,
  emptyText = "Nothing has happened here yet.",
}: {
  items: ActivityItem[];
  timeZone: string;
  /** Workspace-wide feeds name the client and link to the record. */
  showContext?: boolean;
  emptyText?: string;
}) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <ol className="space-y-1">
      {items.map((item, i) => {
        const Icon = ICONS[item.kind] ?? PencilLine;
        const text = describe(item, showContext, timeZone);
        const last = i === items.length - 1;
        return (
          <li key={item.id} className="relative flex gap-3 pb-4">
            {!last && (
              <span aria-hidden className="absolute top-8 bottom-0 left-[13px] w-px bg-border" />
            )}
            <span className="relative grid size-[27px] shrink-0 place-items-center border border-border bg-background text-muted-foreground">
              <Icon className="size-3.5" strokeWidth={1.6} />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="text-sm leading-snug">
                {showContext ? (
                  <Link
                    href={
                      item.projectId
                        ? `/app/projects/${item.projectId}`
                        : `/app/clients/${item.clientId}`
                    }
                    className="underline-offset-4 hover:underline"
                  >
                    {text}
                  </Link>
                ) : (
                  text
                )}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                <span className="type-data text-[0.7rem]">
                  {formatTimestamp(item.createdAt, timeZone)}
                </span>
                {item.actorName && <span className="ml-2">{item.actorName}</span>}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
