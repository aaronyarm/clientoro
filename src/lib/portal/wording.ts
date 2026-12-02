import type { FormState } from "@/lib/crm/form-state";

/** Shared wording for refused uploads, in the studio and the portal. */
export function uploadError(
  reason: "not_found" | "empty" | "too_large" | "type" | "rate_limited" | "no_access",
): FormState {
  switch (reason) {
    case "type":
      return {
        fieldErrors: {
          file: "That type of file can't be shared. Use PDF, images, Office documents, text or ZIP.",
        },
      };
    case "too_large":
      return { fieldErrors: { file: "Files can be up to 10 MB." } };
    case "empty":
      return { fieldErrors: { file: "That file is empty." } };
    case "rate_limited":
      return { error: "Many files were shared in the last hour. Try again later." };
    case "no_access":
      return { error: "This link no longer works. Ask the studio for a new one." };
    default:
      return { error: "This project no longer exists." };
  }
}

export function messageError(
  reason: "not_found" | "empty" | "too_long" | "rate_limited" | "no_access",
): FormState {
  switch (reason) {
    case "empty":
      return { fieldErrors: { body: "Write a message first." } };
    case "too_long":
      return { fieldErrors: { body: "Keep it under 5,000 characters." } };
    case "rate_limited":
      return { error: "Many messages were sent in the last hour. Try again later." };
    case "no_access":
      return { error: "This link no longer works. Ask the studio for a new one." };
    default:
      return { error: "This project no longer exists." };
  }
}
