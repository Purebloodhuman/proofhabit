import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ProviderError,
  verify,
  VerificationInput,
} from "../src/services/providers";
import { TaskVersion } from "../src/domain/types";
const task = {
  title: "Water",
  description: "Drink water",
  evidence: "A visible glass of water",
} as TaskVersion;
const result = {
  schemaVersion: "1",
  decision: "verified",
  confidence: 0.95,
  reasonCode: "evidence_matches",
  reason: "A glass of water is visible.",
};
const input: VerificationInput = {
  provider: "gemini",
  model: "gemini-test",
  key: "test-key-only",
  image: "AA==",
  task,
  signal: new AbortController().signal,
};
test("Gemini uses fixed HTTPS origin, header key and inline image; validates output", async () => {
  let captured: any;
  const transport: typeof fetch = async (url, options) => {
    captured = { url, options };
    return new Response(
      JSON.stringify({
        candidates: [
          { content: { parts: [{ text: JSON.stringify(result) }] } },
        ],
      }),
    );
  };
  const output = await verify(input, transport);
  assert.equal(output.decision, "verified");
  assert.equal(captured.options.headers["x-goog-api-key"], "test-key-only");
  assert.ok(!captured.url.includes("test-key-only"));
  assert.equal(
    JSON.parse(captured.options.body).contents[0].parts[1].inline_data.data,
    "AA==",
  );
});
test("OpenRouter requires private structured-output routing and user-selected model", async () => {
  let body: any;
  const transport: typeof fetch = async (_url, options) => {
    body = JSON.parse(options!.body as string);
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(result) } }],
      }),
    );
  };
  const output = await verify(
    { ...input, provider: "openrouter", model: "provider/vision" },
    transport,
  );
  assert.equal(output.provider, "openrouter");
  assert.equal(body.provider.data_collection, "deny");
  assert.equal(body.provider.require_parameters, true);
  assert.equal(body.model, "provider/vision");
  assert.equal(body.response_format.type, "json_schema");
});
test("401 pauses, 429 retries, and outages never produce evidence rejection", async () => {
  await assert.rejects(
    verify(input, async () => new Response("", { status: 401 })),
    (e) => e instanceof ProviderError && !e.retryable,
  );
  await assert.rejects(
    verify(
      input,
      async () =>
        new Response("", { status: 429, headers: { "Retry-After": "60" } }),
    ),
    (e) => e instanceof ProviderError && e.retryable && e.retryAfter === 60000,
  );
  await assert.rejects(
    verify(input, async () => {
      throw new Error("network");
    }),
    (e) => e instanceof ProviderError && e.retryable,
  );
});
test("malformed provider content retries and safety refusal is uncertain", async () => {
  await assert.rejects(
    verify(
      input,
      async () =>
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "invalid" }] } }],
          }),
        ),
    ),
    (e) => e instanceof ProviderError && e.retryable,
  );
  const output = await verify(
    input,
    async () =>
      new Response(
        JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }),
      ),
  );
  assert.equal(output.decision, "uncertain");
});
