/** What a form's server action returns: nothing on success (it redirects), or errors. */
export type FormState = { error?: string; fieldErrors?: Record<string, string> } | null;
