import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import type { FormState } from "@/lib/crm/form-state";
import { formatTimestamp } from "@/lib/format";
import type { MessageItem } from "@/lib/portal/messages";
import { cn } from "@/lib/utils";

/**
 * The project thread, oldest first. Shared by the studio and the portal:
 * `viewer` decides whose messages read as "You". Client messages carry a
 * peach rule, studio messages an indigo one.
 */
export function MessageThread({
  messages,
  viewer,
  studioName,
  clientName,
  timeZone,
  action,
  placeholder,
  emptyText,
}: {
  messages: MessageItem[];
  viewer: "studio" | "client";
  studioName: string;
  clientName: string;
  timeZone: string;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  placeholder: string;
  emptyText: string;
}) {
  return (
    <div>
      {messages.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <ol className="space-y-6" aria-label="Messages">
          {messages.map((m) => {
            const mine = (viewer === "client") === m.fromClient;
            const who = m.fromClient
              ? viewer === "client"
                ? "You"
                : clientName
              : viewer === "studio"
                ? (m.authorName ?? "Former member")
                : studioName;
            return (
              <li
                key={m.id}
                className={cn(
                  "border-l-2 pl-4",
                  m.fromClient ? "border-stage-inquiry" : "border-stage-delivered",
                  mine && "sm:ml-10",
                )}
              >
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-medium">{who}</span>
                  <span className="type-data text-[0.7rem] text-muted-foreground">
                    {formatTimestamp(m.createdAt, timeZone)}
                  </span>
                </p>
                <p className="mt-1.5 leading-relaxed break-words whitespace-pre-line">{m.body}</p>
              </li>
            );
          })}
        </ol>
      )}
      <ActionForm
        action={action}
        resetOnSuccess
        className="mt-6 border border-border bg-card p-3 focus-within:border-foreground/50"
      >
        <Field
          name="body"
          id="message-body"
          label="Message"
          multiline
          rows={3}
          placeholder={placeholder}
          className="[&_label]:sr-only [&_textarea]:border-0 [&_textarea]:bg-transparent [&_textarea]:px-1 [&_textarea]:shadow-none [&_textarea]:focus-visible:ring-0 [&_textarea]:focus-visible:outline-none"
        />
        <div className="mt-2 flex justify-end">
          <SubmitButton size="default" pendingLabel="Sending…">
            Send message
          </SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
