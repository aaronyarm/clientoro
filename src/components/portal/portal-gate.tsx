import { PortalNotice } from "@/components/portal/portal-shell";
import { requestFreshLinkAction } from "@/app/(portal)/p/portal-actions";
import type { PortalLookup } from "@/lib/portal/access";
import { FreshLinkButton } from "./fresh-link";

/** What a client sees when their portal link doesn't open. */
export function PortalRefusal({
  lookup,
  token,
}: {
  lookup: Exclude<PortalLookup, { status: "ok" }>;
  token: string;
}) {
  if (lookup.status === "expired") {
    return (
      <PortalNotice
        title="This link has expired"
        action={
          lookup.canResend && <FreshLinkButton action={requestFreshLinkAction.bind(null, token)} />
        }
      >
        Portal links work for two weeks, to keep your documents private.{" "}
        {lookup.canResend
          ? `We can email a new one to the address ${lookup.studioName} has for you.`
          : `Ask ${lookup.studioName} for a new one.`}
      </PortalNotice>
    );
  }
  if (lookup.status === "revoked") {
    return (
      <PortalNotice title="This link was turned off">
        {lookup.studioName} turned off this portal link. If you still need access, contact them
        directly.
      </PortalNotice>
    );
  }
  return (
    <PortalNotice title="This link isn't working">
      It may have been copied incompletely. Open it again from the email, or ask the studio to send
      a new one.
    </PortalNotice>
  );
}
