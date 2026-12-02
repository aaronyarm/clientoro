import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CopyLink } from "@/components/studio/copy-link";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Panel, Section } from "@/components/studio/page-header";
import { getDb } from "@/db/client";
import { formatTimestamp } from "@/lib/format";
import { answerText, visibleFields } from "@/lib/forms/fields";
import { getRequest } from "@/lib/forms/questionnaires";
import { publicUrl } from "@/lib/public-url";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Questionnaire" };

export default function QuestionnaireRequestPage({
  params,
}: PageProps<"/app/questionnaires/[requestId]">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <QuestionnaireRequest params={params} />
    </Suspense>
  );
}

async function QuestionnaireRequest({
  params,
}: {
  params: PageProps<"/app/questionnaires/[requestId]">["params"];
}) {
  const { workspace } = await requireStudioContext();
  const { requestId } = await params;
  const data = await getRequest(getDb(), workspace.id, requestId);
  if (!data) notFound();
  const { request, answers, projectTitle, clientName } = data;
  const shown = answers ? visibleFields(request.fields, answers) : request.fields;

  return (
    <>
      <PageHeader
        back={{ href: `/app/projects/${request.projectId}`, label: projectTitle }}
        context={clientName}
        title={request.title}
      />
      <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
        <Section title={answers ? "Answers" : "Questions"}>
          <dl className="divide-y divide-border border-y border-border">
            {shown.map((field) => (
              <div
                key={field.id}
                className="grid gap-1 py-4 sm:grid-cols-[minmax(0,16rem)_1fr] sm:gap-6"
              >
                <dt className="text-sm text-muted-foreground">{field.label}</dt>
                <dd className="text-sm whitespace-pre-wrap">
                  {answers ? (
                    answerText(answers[field.id]) || (
                      <span className="text-muted-foreground">No answer</span>
                    )
                  ) : (
                    <span className="text-muted-foreground">Waiting for the client</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </Section>
        <aside>
          <Panel>
            <dl className="divide-y divide-border text-sm">
              <div className="flex justify-between gap-4 px-4 py-3">
                <dt className="text-muted-foreground">Sent</dt>
                <dd className="type-data text-xs">
                  {formatTimestamp(request.sentAt, workspace.timezone)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 px-4 py-3">
                <dt className="text-muted-foreground">Answered</dt>
                <dd className="type-data text-xs">
                  {request.completedAt
                    ? formatTimestamp(request.completedAt, workspace.timezone)
                    : "Not yet"}
                </dd>
              </div>
            </dl>
            {request.status === "sent" && (
              <div className="border-t border-border p-4">
                <CopyLink
                  url={publicUrl(`/p/questionnaire/${request.token}`)}
                  label="Client's private link"
                />
              </div>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
