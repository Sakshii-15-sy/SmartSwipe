// Shared Groq (free LLM API) client used by the cover letter, resume tips and
// interview prep routes.
//
// Groq retires and renames models over time, so instead of trusting one
// hardcoded name forever: use GROQ_MODEL from .env.local if set, otherwise
// try a default, and if Groq says the model doesn't exist (404), ask Groq's
// /models endpoint what IS available, pick a chat model, and retry once.

const GROQ_BASE = "https://api.groq.com/openai/v1";
const DEFAULT_MODEL = "llama-3.1-8b-instant";

let cachedModel: string | null = null;

export class GroqError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GroqError";
    this.status = status;
  }
}

export function groqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY);
}

function apiKey(): string {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new GroqError("GROQ_API_KEY is not set", 503);
  return key;
}

async function pickAvailableModel(): Promise<string> {
  const res = await fetch(`${GROQ_BASE}/models`, {
    headers: { Authorization: `Bearer ${apiKey()}` },
  });
  if (!res.ok) {
    throw new GroqError(`Couldn't list Groq models (${res.status})`, res.status);
  }
  const data = await res.json();
  const ids: string[] = (data.data || []).map((m: { id: string }) => m.id);

  // Skip non-chat models (speech, safety classifiers, embeddings, etc.)
  const chatModels = ids.filter(
    (id) => !/whisper|guard|tts|playai|embed|orpheus/i.test(id)
  );
  if (chatModels.length === 0) {
    throw new GroqError("No chat models available on this Groq account", 404);
  }
  // Prefer a small, fast Llama-family model: plenty for short writing tasks.
  return (
    chatModels.find((id) => /instant|8b/i.test(id)) ||
    chatModels.find((id) => /llama/i.test(id)) ||
    chatModels[0]
  );
}

async function callChat(
  model: string,
  system: string,
  user: string,
  maxTokens: number,
  temperature: number
): Promise<Response> {
  return fetch(`${GROQ_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey()}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      max_tokens: maxTokens,
      temperature,
    }),
  });
}

export async function groqChat(opts: {
  system: string;
  user: string;
  maxTokens?: number;
  temperature?: number;
}): Promise<string> {
  const { system, user, maxTokens = 600, temperature = 0.7 } = opts;

  let model = cachedModel || process.env.GROQ_MODEL || DEFAULT_MODEL;
  let res = await callChat(model, system, user, maxTokens, temperature);

  if (res.status === 404) {
    model = await pickAvailableModel();
    console.warn(`Groq model not found, switching to: ${model}`);
    res = await callChat(model, system, user, maxTokens, temperature);
  }
  cachedModel = model;

  if (!res.ok) {
    const body = await res.text();
    throw new GroqError(`Groq API error (${res.status}): ${body}`, res.status);
  }

  const data = await res.json();
  const text: string | undefined = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new GroqError("Groq returned an empty response", 502);
  return text;
}

/** Turns an error from groqChat into a friendly message + HTTP status. */
export function describeGroqError(err: unknown): {
  message: string;
  status: number;
} {
  if (err instanceof GroqError) {
    if (err.status === 429) {
      return {
        message:
          "The free AI service is busy right now (rate limit). Wait a minute and try again.",
        status: 429,
      };
    }
    if (err.status === 401 || err.status === 403) {
      return {
        message:
          "The AI service rejected the API key. Check GROQ_API_KEY in .env.local and restart the server.",
        status: 502,
      };
    }
  }
  return {
    message: "Couldn't generate that right now. Try again in a moment.",
    status: 500,
  };
}
