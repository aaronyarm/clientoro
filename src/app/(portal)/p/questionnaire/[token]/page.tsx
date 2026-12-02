import type { Metadata } from "next";
import { Suspense } from "react";
import { submitQuestionnaireAction } from "../../../public-actions";
import { FormRenderer } from "@/components/forms/form-renderer";
import { PortalNotice, PortalShell } from "@/components/portal/portal-shell";
import { getDb } from "@/db/client";
import { getRequestByToken } from "@/lib/forms/questionnaires";

export const metadata: Metadata = { title: "Questionnaire" };

export default function QuestionnairePage({ params }: PageProps<"/p/questionnaire/[token]">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <Questionnaire params={params} />
    </Suspense>
  );
}

async function Questionnaire({
  params,
}: {
  params: PageProps<"/p/questionnaire/[token]">["params"];
}) {
  const { token } = await params;
  const data = await getRequestByToken(getDb(), token);
  if (!data) {
    return (
      <PortalNotice title="This link isn't working">
        The questionnaire may have been withdrawn, or the link was copied incompletely. Ask the
        studio to send it again.
      </PortalNotice>
    );
  }
  const { request, studioName, clientName, projectTitle } = data;
  const done = (
    <div role="status" className="border-l-2 border-primary bg-card px-5 py-5">
      <p className="font-medium">Thank you, your answers are in.</p>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        {studioName} will read them before your next conversation.
      </p>
    </div>
  );
  return (
    <PortalShell studioName={studioName}>
      <p className="mt-6 text-sm text-muted-foreground">
        For {clientName}, {projectTitle}
      </p>
      <h1 className="type-display mt-3 text-[2.4rem] sm:text-[3.25rem]">{request.title}</h1>
      {request.status === "completed" ? (
        <div className="mt-10 max-w-xl">{done}</div>
      ) : (
        <>
          {request.intro && (
            <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground">{request.intro}</p>
          )}
          <div className="mt-10 max-w-xl">
            <FormRenderer
              fields={request.fields}
              action={submitQuestionnaireAction.bind(null, token)}
              submitLabel="Send answers"
              done={done}
            />
          </div>
        </>
      )}
    </PortalShell>
  );
}
