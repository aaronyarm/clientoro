/**
 * Optional AI step for rebuilding imported PDFs into templates. Any
 * OpenAI-compatible chat completions API works (`AI_BASE_URL`, `AI_API_KEY`,
 * `AI_MODEL`). Injected like Mailer and Storage; nothing reads the env at import
 * time, and the key is never logged.
 */
export type AiClient = {
  /** Returns the model's reply text, expected to be one JSON object. */
  completeJson(system: string, user: string): Promise<string>;
};

export const AI_TIMEOUT_MS = 90_000;
/** Largest reply accepted, in characters. */
export const AI_MAX_REPLY = 200_000;

export class AiError extends Error {}

export function openAiCompatible(options: {
  baseUrl: string;
  apiKey: string;
  model: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}): AiClient {
  const doFetch = options.fetch ?? fetch;
  const url = `${options.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  return {
    async completeJson(system, user) {
      let response: Response;
      try {
        response = await doFetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${options.apiKey}`,
          },
          body: JSON.stringify({
            model: options.model,
            temperature: 0,
            max_tokens: 8000,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
          }),
          signal: AbortSignal.timeout(options.timeoutMs ?? AI_TIMEOUT_MS),
        });
      } catch (error) {
        const timedOut = error instanceof Error && error.name === "TimeoutError";
        throw new AiError(
          timedOut ? "The AI service took too long." : "The AI service couldn't be reached.",
        );
      }
      if (!response.ok) {
        // Status only: provider error bodies can echo request details.
        throw new AiError(`The AI service answered with an error (HTTP ${response.status}).`);
      }
      const raw = await response.text();
      if (raw.length > AI_MAX_REPLY * 2) throw new AiError("The AI reply was too long.");
      let content: unknown;
      try {
        content = (JSON.parse(raw) as { choices?: { message?: { content?: unknown } }[] })
          .choices?.[0]?.message?.content;
      } catch {
        throw new AiError("The AI service sent a reply that isn't JSON.");
      }
      if (typeof content !== "string" || !content.trim())
        throw new AiError("The AI reply was empty.");
      if (content.length > AI_MAX_REPLY) throw new AiError("The AI reply was too long.");
      return content;
    },
  };
}

/** The configured client, or null when AI isn't set up (the importer then skips AI). */
export function aiFromEnv(env: NodeJS.ProcessEnv = process.env): AiClient | null {
  const baseUrl = env.AI_BASE_URL?.trim();
  const apiKey = env.AI_API_KEY?.trim();
  const model = env.AI_MODEL?.trim();
  if (!baseUrl || !apiKey || !model) return null;
  return openAiCompatible({ baseUrl, apiKey, model });
}
