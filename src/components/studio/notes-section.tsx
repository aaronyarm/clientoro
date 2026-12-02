import { Trash2 } from "lucide-react";
import { addNoteAction, deleteNoteAction } from "@/app/(studio)/app/actions";
import { Button } from "@/components/ui/button";
import type { listNotes } from "@/lib/crm/notes";
import { formatTimestamp, initials } from "@/lib/format";
import { ActionForm, Field, SubmitButton } from "./form";
import { Section } from "./page-header";

type NoteItem = Awaited<ReturnType<typeof listNotes>>[number];

export function NotesSection({
  notes,
  target,
  timeZone,
  showProject = false,
}: {
  notes: NoteItem[];
  target: { clientId: string; projectId?: string };
  timeZone: string;
  showProject?: boolean;
}) {
  return (
    <Section title="Notes">
      <ActionForm
        action={addNoteAction.bind(null, target)}
        resetOnSuccess
        className="border border-border bg-card p-3 focus-within:border-foreground/50"
      >
        <Field
          name="body"
          label="New note"
          multiline
          rows={3}
          placeholder="Call notes, preferences, anything worth remembering"
          className="[&_label]:sr-only [&_textarea]:border-0 [&_textarea]:px-1 [&_textarea]:shadow-none [&_textarea]:focus-visible:ring-0 [&_textarea]:focus-visible:outline-none [&_textarea]:bg-transparent"
        />
        <div className="mt-2 flex justify-end">
          <SubmitButton size="default" pendingLabel="Adding…">
            Add note
          </SubmitButton>
        </div>
      </ActionForm>

      {notes.length === 0 ? (
        <p className="mt-5 text-sm text-muted-foreground">No notes yet.</p>
      ) : (
        <ul className="mt-5 space-y-5">
          {notes.map((note) => (
            <li key={note.id} className="group flex gap-3">
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center bg-peach text-[0.7rem] font-medium text-indigo"
              >
                {note.authorName
                  ? initials(note.authorName)
                  : note.source
                    ? initials(note.source)
                    : "?"}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm">
                    <span className="font-medium">
                      {note.authorName ?? note.source ?? "Former member"}
                    </span>
                    <span className="type-data ml-2 text-[0.7rem] text-muted-foreground">
                      {formatTimestamp(note.createdAt, timeZone)}
                    </span>
                    {showProject && note.projectTitle && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        on {note.projectTitle}
                      </span>
                    )}
                  </p>
                  <form action={deleteNoteAction.bind(null, note.id)}>
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Delete note"
                      className="text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-destructive"
                    >
                      <Trash2 />
                    </Button>
                  </form>
                </div>
                <p className="mt-1 text-[0.925rem] leading-relaxed whitespace-pre-wrap">
                  {note.body}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
