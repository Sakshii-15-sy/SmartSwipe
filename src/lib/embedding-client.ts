const MATCHING_SERVICE_URL =
  process.env.MATCHING_SERVICE_URL || "http://localhost:8000";

/**
 * Asks the Python matching service to embed texts (used for resumes).
 * Returns null if the service can't be reached in time, e.g. it's waking up
 * from sleep on a free host, so callers can carry on without blocking.
 */
export async function embedTexts(
  texts: string[],
  timeoutMs: number
): Promise<number[][] | null> {
  try {
    const res = await fetch(`${MATCHING_SERVICE_URL}/embed`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.MATCH_API_KEY
          ? { "x-api-key": process.env.MATCH_API_KEY }
          : {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({ texts }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.vectors) ? data.vectors : null;
  } catch (err) {
    console.warn("Embedding service unreachable:", (err as Error).message);
    return null;
  }
}
