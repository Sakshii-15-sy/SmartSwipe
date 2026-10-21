// Run with: npx tsx scripts/tests/test-groq-parse.ts
import assert from "assert";
import { parseBullets, parseQuestions } from "../../src/lib/parse";
import { groqChat, describeGroqError, GroqError } from "../../src/lib/groq";

(async () => {
  // ---- parsers ---------------------------------------------------------
  assert.deepStrictEqual(
    parseBullets("- Add SQL to your skills\n- **Highlight** the dashboard project\n- Quantify results"),
    ["Add SQL to your skills", "Highlight the dashboard project", "Quantify results"]
  );
  assert.deepStrictEqual(
    parseBullets("Here are 3 tips:\n1. First tip\n2) Second tip\n• Third tip\n- Fourth tip", 3),
    ["First tip", "Second tip", "Third tip"]
  );
  assert.deepStrictEqual(parseBullets("Here are tips:\nDo this\nDo that"), ["Do this", "Do that"]);
  assert.deepStrictEqual(parseBullets(""), []);

  const qs = parseQuestions(
    "Q1: What is a JOIN in SQL?\nTip: Give an example with two tables.\n\nQ2: Tell me about a time you led a project.\nTip: Use the STAR method.\nQ3: Why this company?"
  );
  assert.strictEqual(qs.length, 3);
  assert.deepStrictEqual(qs[0], { question: "What is a JOIN in SQL?", tip: "Give an example with two tables." });
  assert.strictEqual(qs[2].tip, "");
  assert.strictEqual(parseQuestions("1. Explain indexing?\nTip: be concise")[0].tip, "be concise");
  assert.deepStrictEqual(parseQuestions("Sure!\nWhat is Python?\nWhy us?").map((q) => q.question), ["What is Python?", "Why us?"]);
  console.log("ok: parsers handle clean and messy model output");

  // ---- groqChat with a mocked fetch -----------------------------------
  process.env.GROQ_API_KEY = "test-key";
  const calls: string[] = [];
  const realFetch = globalThis.fetch;

  // Scenario 1: default model is retired (404) -> discover a model -> retry works
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push(String(url));
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    if (String(url).endsWith("/models")) {
      return json({ data: [{ id: "whisper-large-v3" }, { id: "llama-guard-4" }, { id: "llama-3.3-70b" }, { id: "llama-4-8b-instant" }] });
    }
    const model = JSON.parse(String(init?.body)).model;
    if (model === "llama-3.1-8b-instant") {
      return json({ error: { code: "model_not_found" } }, 404);
    }
    return json({ choices: [{ message: { content: "  hello from " + model + "  " } }] });
  }) as typeof fetch;

  const out = await groqChat({ system: "s", user: "u" });
  assert.strictEqual(out, "hello from llama-4-8b-instant", out);
  assert(calls.some((c) => c.endsWith("/models")), "should have asked for the model list");
  console.log("ok: 404 -> model discovery (skips whisper/guard) -> retry succeeds:", out);

  // Scenario 2: next call reuses the discovered model, no second /models lookup
  calls.length = 0;
  await groqChat({ system: "s", user: "u" });
  assert(!calls.some((c) => c.endsWith("/models")), "discovered model should be cached");
  console.log("ok: discovered model is cached");

  // Scenario 3: rate limit and bad key produce friendly errors
  globalThis.fetch = (async () => new Response("slow down", { status: 429 })) as typeof fetch;
  await assert.rejects(groqChat({ system: "s", user: "u" }), (e: unknown) => e instanceof GroqError && e.status === 429);
  assert.strictEqual(describeGroqError(new GroqError("x", 429)).status, 429);
  assert(/busy/i.test(describeGroqError(new GroqError("x", 429)).message));
  assert(/API key/i.test(describeGroqError(new GroqError("x", 401)).message));
  assert.strictEqual(describeGroqError(new Error("boom")).status, 500);
  console.log("ok: rate-limit / bad-key errors map to friendly messages");

  // Scenario 4: empty completion is an error, not a blank letter
  globalThis.fetch = (async () => new Response(JSON.stringify({ choices: [{ message: { content: "  " } }] }), { status: 200 })) as typeof fetch;
  await assert.rejects(groqChat({ system: "s", user: "u" }), /empty/i);
  console.log("ok: empty response is rejected");

  globalThis.fetch = realFetch;
  console.log("ALL GROQ + PARSER TESTS PASSED");
})().catch((e) => { console.error(e); process.exit(1); });
