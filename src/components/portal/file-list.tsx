import { FileText, Trash2 } from "lucide-react";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { ActionForm, FileField, SubmitButton } from "@/components/studio/form";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/crm/form-state";
import { formatTimestamp } from "@/lib/format";
import { ACCEPT, formatBytes, type ProjectFileItem } from "@/lib/portal/files";

/** Files on a project with an upload form. Shared by the studio and the portal. */
export function FileList({
  files,
  hrefFor,
  viewer,
  studioName,
  clientName,
  timeZone,
  uploadAction,
  removeActionFor,
  emptyText,
}: {
  files: ProjectFileItem[];
  hrefFor: (fileId: string) => string;
  viewer: "studio" | "client";
  studioName: string;
  clientName: string;
  timeZone: string;
  uploadAction: (state: FormState, formData: FormData) => Promise<FormState>;
  removeActionFor?: (fileId: string) => () => Promise<FormState>;
  emptyText: string;
}) {
  return (
    <div>
      {files.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-border border-y border-border">
          {files.map((f) => {
            const by = f.fromClient
              ? viewer === "client"
                ? "you"
                : clientName
              : viewer === "studio"
                ? (f.uploaderName ?? "a former member")
                : studioName;
            return (
              <li key={f.id} className="flex items-center gap-3 py-3">
                <FileText className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.6} />
                <div className="min-w-0 flex-1">
                  <a
                    href={hrefFor(f.id)}
                    download
                    className="block truncate text-sm font-medium underline-offset-4 hover:underline"
                  >
                    {f.name}
                  </a>
                  <p className="text-xs text-muted-foreground">
                    <span className="type-data">{formatBytes(f.size)}</span>, shared by {by},{" "}
                    <span className="type-data">{formatTimestamp(f.createdAt, timeZone)}</span>
                  </p>
                </div>
                {removeActionFor && (
                  <ConfirmAction
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`Remove ${f.name}`}>
                        <Trash2 />
                      </Button>
                    }
                    title={`Remove ${f.name}?`}
                    description={`It's deleted for you and for ${clientName}, and can't be brought back.`}
                    confirmLabel="Remove file"
                    pendingLabel="Removing…"
                    destructive
                    action={removeActionFor(f.id)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ActionForm
        action={uploadAction}
        resetOnSuccess
        className="mt-5 flex flex-wrap items-start gap-3"
      >
        <FileField
          name="file"
          id="file-upload"
          label="Share a file"
          accept={ACCEPT}
          hint="PDF, images, Office documents, text or ZIP, up to 10 MB."
        />
        <SubmitButton size="lg" variant="outline" pendingLabel="Uploading…" className="mt-7">
          Upload
        </SubmitButton>
      </ActionForm>
    </div>
  );
}
