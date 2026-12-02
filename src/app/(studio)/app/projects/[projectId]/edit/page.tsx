import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { updateProjectAction } from "../../../actions";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Panel } from "@/components/studio/page-header";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getDb } from "@/db/client";
import { PROJECT_STATUSES } from "@/db/schema";
import { getProject } from "@/lib/crm/projects";
import { STATUS_LABELS } from "@/lib/crm/stages";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Edit project" };

export default function EditProjectPage({ params }: PageProps<"/app/projects/[projectId]/edit">) {
  return (
    <div className="max-w-2xl">
      <Suspense fallback={<LoadingText />}>
        <EditProject params={params} />
      </Suspense>
    </div>
  );
}

async function EditProject({
  params,
}: {
  params: PageProps<"/app/projects/[projectId]/edit">["params"];
}) {
  const { workspace } = await requireStudioContext();
  const { projectId } = await params;
  const found = await getProject(getDb(), workspace.id, projectId);
  if (!found) notFound();
  const { project } = found;
  return (
    <>
      <PageHeader
        back={{ href: `/app/projects/${project.id}`, label: project.title }}
        title="Edit project"
        description="Change the stage from the project page."
      />
      <Panel className="p-6 sm:p-8">
        <ActionForm
          action={updateProjectAction.bind(null, project.id)}
          className="grid gap-5 sm:grid-cols-2"
        >
          <Field
            name="title"
            label="Project title"
            required
            defaultValue={project.title}
            className="sm:col-span-2"
            autoComplete="off"
          />
          <Field
            name="eventDate"
            label="Event date"
            type="date"
            defaultValue={project.eventDate ?? ""}
          />
          <div>
            <Label htmlFor="status" className="mb-2">
              Status
            </Label>
            <Select name="status" defaultValue={project.status}>
              <SelectTrigger id="status" className="h-10 w-full bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROJECT_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="mt-3 flex justify-end sm:col-span-2">
            <SubmitButton>Save changes</SubmitButton>
          </div>
        </ActionForm>
      </Panel>
    </>
  );
}
