import Link from "next/link";
import type { ActivityItem } from "@/lib/crm/activity";
import { isProjectStage, STAGE_LABELS } from "@/lib/crm/stages";
import { formatTimestamp } from "@/lib/format";

function describe(item: ActivityItem, showContext: boolean): string {
  const data = item.data as Record<string, unknown>;
  const title = item.projectTitle ?? (typeof data.title === "string" ? data.title : "project");
  switch (item.kind) {
    case "client_created":
      return showContext ? `New client: ${item.clientName}` : "Client added";
    case "client_updated":
      return showContext ? `Updated ${item.clientName}'s details` : "Client details updated";
    case "project_created":
      return `Project “${title}” created`;
    case "project_updated":
      return `Project “${title}” updated`;
    case "stage_changed": {
      const from = isProjectStage(data.from) ? STAGE_LABELS[data.from] : "?";
      const to = isProjectStage(data.to) ? STAGE_LABELS[data.to] : "?";
      return showContext ? `“${title}” moved from ${from} to ${to}` : `Moved from ${from} to ${to}`;
    }
    case "note_added":
      return `Note: “${typeof data.excerpt === "string" ? data.excerpt : ""}”`;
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
  /** Workspace-wide feeds name the client and link to it. */
  showContext?: boolean;
  emptyText?: string;
}) {
  if (items.length === 0) return <p className="text-sm text-muted">{emptyText}</p>;
  return (
    <ol className="relative space-y-5 border-l border-line pl-5">
      {items.map((item) => (
        <li key={item.id} className="relative">
          <span
            aria-hidden
            className="absolute top-1.5 -left-[25px] size-2.5 rounded-full border-2 border-paper bg-accent"
          />
          <p className="text-sm">
            {showContext ? (
              <Link
                href={
                  item.projectId
                    ? `/app/projects/${item.projectId}`
                    : `/app/clients/${item.clientId}`
                }
                className="hover:underline"
              >
                {describe(item, true)}
              </Link>
            ) : (
              describe(item, false)
            )}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {formatTimestamp(item.createdAt, timeZone)}
            {item.actorName ? ` · ${item.actorName}` : ""}
          </p>
        </li>
      ))}
    </ol>
  );
}
