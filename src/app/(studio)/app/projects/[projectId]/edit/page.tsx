import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { updateProjectAction } from "../../../actions";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { inputClass } from "@/components/studio/styles";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader } from "@/components/studio/page-header";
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
      <ActionForm
        action={updateProjectAction.bind(null, project.id)}
        className="grid gap-5 rounded-2xl border border-line bg-white p-6 sm:grid-cols-2"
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
          <label htmlFor="status" className="block text-sm font-medium">
            Status
          </label>
          <select id="status" name="status" defaultValue={project.status} className={inputClass}>
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex justify-end sm:col-span-2">
          <SubmitButton>Save changes</SubmitButton>
        </div>
      </ActionForm>
    </>
  );
}
