import { addNoteAction, deleteNoteAction } from "@/app/(studio)/app/actions";
import type { listNotes } from "@/lib/crm/notes";
import { formatTimestamp } from "@/lib/format";
import { ActionForm, Field, SubmitButton } from "./form";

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
    <section aria-labelledby="notes-heading">
      <h2 id="notes-heading" className="font-display text-lg font-semibold">
        Notes
      </h2>
      <ActionForm action={addNoteAction.bind(null, target)} className="mt-3" resetOnSuccess>
        <Field
          name="body"
          label="Add a note"
          multiline
          rows={3}
          placeholder="Call notes, preferences, anything worth remembering."
        />
        <div className="mt-2 flex justify-end">
          <SubmitButton pendingLabel="Adding…">Add note</SubmitButton>
        </div>
      </ActionForm>
      {notes.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No notes yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {notes.map((note) => (
            <li key={note.id} className="rounded-xl border border-line bg-white p-4">
              <p className="text-sm whitespace-pre-wrap">{note.body}</p>
              <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted">
                <span>
                  {formatTimestamp(note.createdAt, timeZone)}
                  {note.authorName ? ` · ${note.authorName}` : ""}
                  {showProject && note.projectTitle ? ` · ${note.projectTitle}` : ""}
                </span>
                <form action={deleteNoteAction.bind(null, note.id)}>
                  <button type="submit" className="hover:text-red-700">
                    Delete
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
