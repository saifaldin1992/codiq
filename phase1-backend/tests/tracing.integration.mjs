/**
 * ق-324 — OpenTelemetry traces behind CODIQ_OTEL_ENDPOINT.
 *
 *   1. With no endpoint nothing is recorded and nothing is sent.
 *   2. With one, a request becomes an OTLP server span: its span id IS the `x-request-id` the
 *      logs carry, its name and `http.route` are the route PATTERN (no id, no query, no phone
 *      number), and the configured headers carry the backend's key.
 *   3. A job pass is an internal span, and a failed one is marked as an error.
 *   4. A valid inbound `traceparent` is linked, never adopted; a malformed one is ignored.
 *   5. Sampling drops healthy requests at ratio 0 but keeps a failed job.
 *   6. An endpoint that is not https (and not loopback) is refused at start.
 *   7. A batch goes out on its own five seconds after its first span.
 *
 * Run: pnpm tracing:test
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";

const { createApp } = await import("../src/http/app.ts");
const { runJobPass } = await import("../src/logging/context.ts");
const tracing = await import("../src/observability/tracing.ts");

// A fake collector: every POST body and its headers, as received.
const received = [];
const collector = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    received.push({ url: request.url, headers: request.headers, body: JSON.parse(body) });
    response.writeHead(200, { "content-type": "application/json" }).end("{}");
  });
});
collector.listen(0);
await new Promise((resolve) => collector.once("listening", resolve));
const collectorUrl = `http://127.0.0.1:${collector.address().port}`;

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const spansOf = () =>
  received.flatMap((post) => post.body.resourceSpans.flatMap((r) => r.scopeSpans[0].spans));
const attr = (span, key) => {
  const value = span.attributes.find((a) => a.key === key)?.value;
  return value?.stringValue ?? (value?.intValue !== undefined ? Number(value.intValue) : undefined);
};

try {
  // ── 1. inert ──
  assert.equal(tracing.initTracing({}), false);
  await fetch(`${base}/health`);
  await tracing.flushTracing();
  assert.equal(received.length, 0, "no endpoint, nothing sent");

  // ── 6. not https ──
  assert.equal(tracing.initTracing({ CODIQ_OTEL_ENDPOINT: "http://collector.example.com" }), false);
  assert.equal(tracing.tracingEnabled(), false);
  assert.equal(
    tracing.tracesUrl("https://otlp.example.com/otlp/"),
    "https://otlp.example.com/otlp/v1/traces"
  );

  // ── 2. a request is a span ──
  assert.equal(
    tracing.initTracing({
      CODIQ_OTEL_ENDPOINT: collectorUrl,
      CODIQ_OTEL_HEADERS: "Authorization=Basic%20abc123,x-scope=codiq",
      CODIQ_RELEASE: "test-release",
    }),
    true
  );
  const ok = await fetch(`${base}/health`, {
    headers: { traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01" },
  });
  const okId = ok.headers.get("x-request-id");
  const phone = "07701234567";
  const missing = await fetch(`${base}/nowhere/AbCdEfGhIjKlMnOpQrStUvWxYz012345?q=${phone}`, {
    headers: { traceparent: "not-a-traceparent" },
  });
  const missingId = missing.headers.get("x-request-id");
  await new Promise((resolve) => setTimeout(resolve, 50));
  await tracing.flushTracing();
  assert.equal(received.length, 1);
  const [post] = received;
  assert.equal(post.url, "/v1/traces");
  assert.equal(
    post.headers.authorization,
    "Basic abc123",
    "the backend's key travels in the header"
  );
  assert.equal(post.headers["x-scope"], "codiq");
  const resource = post.body.resourceSpans[0].resource.attributes;
  assert.deepEqual(
    resource.map((a) => [a.key, a.value.stringValue]),
    [
      ["service.name", "codiq-api"],
      ["service.version", "test-release"],
    ]
  );
  const health = spansOf().find((span) => span.spanId === okId);
  assert.ok(health, "the span id is the request id the logs carry");
  assert.match(health.traceId, /^[0-9a-f]{32}$/);
  assert.notEqual(health.traceId, "0af7651916cd43dd8448eb211c80319c", "linked, not adopted");
  assert.deepEqual(health.links, [
    { traceId: "0af7651916cd43dd8448eb211c80319c", spanId: "b7ad6b7169203331" },
  ]);
  assert.equal(health.kind, 2);
  assert.equal(attr(health, "http.response.status_code"), 200);
  assert.equal(attr(health, "http.request.method"), "GET");
  assert.equal(health.status.code, 0);
  assert.ok(BigInt(health.endTimeUnixNano) >= BigInt(health.startTimeUnixNano));

  const unknown = spansOf().find((span) => span.spanId === missingId);
  assert.ok(unknown);
  assert.equal(unknown.links, undefined, "a malformed traceparent is ignored");
  assert.equal(attr(unknown, "http.response.status_code"), 404);
  const wire = JSON.stringify(post.body);
  assert.ok(!wire.includes(phone), "the query never leaves");
  assert.ok(!wire.includes("AbCdEfGhIjKlMnOpQrStUvWxYz012345"), "nor an opaque id in the path");
  assert.equal(unknown.name, `GET ${attr(unknown, "http.route")}`, "named by the pattern");

  // ── 3. job passes ──
  await runJobPass("tracing-test-ok", async () => "done");
  await assert.rejects(
    runJobPass("tracing-test-broken", async () => {
      throw new Error("boom");
    })
  );
  await tracing.flushTracing();
  const jobOk = spansOf().find((span) => span.name === "job tracing-test-ok");
  const jobBroken = spansOf().find((span) => span.name === "job tracing-test-broken");
  assert.ok(jobOk && jobBroken);
  assert.equal(jobOk.kind, 1);
  assert.equal(jobOk.status.code, 0);
  assert.equal(jobBroken.status.code, 2, "a failed pass is an error span");
  assert.equal(attr(jobBroken, "codiq.job"), "tracing-test-broken");

  // ── 5. sampling ──
  tracing.stopTracing();
  tracing.initTracing({ CODIQ_OTEL_ENDPOINT: collectorUrl, CODIQ_OTEL_SAMPLE_RATIO: "0" });
  received.length = 0;
  await fetch(`${base}/health`);
  await assert.rejects(
    runJobPass("tracing-test-sampled", async () => {
      throw new Error("still kept");
    })
  );
  await new Promise((resolve) => setTimeout(resolve, 50));
  await tracing.flushTracing();
  assert.deepEqual(
    spansOf().map((span) => span.name),
    ["job tracing-test-sampled"],
    "ratio 0 drops healthy requests, keeps failures"
  );

  // ── the timer sends by itself, five seconds after the first span ──
  received.length = 0;
  tracing.stopTracing();
  tracing.initTracing({ CODIQ_OTEL_ENDPOINT: collectorUrl });
  await fetch(`${base}/health`);
  await new Promise((resolve) => setTimeout(resolve, 5_500));
  assert.equal(received.length, 1, "no flush call needed");

  console.log(JSON.stringify({ suite: "tracing", ok: true }));
} finally {
  tracing.stopTracing();
  server.close();
  collector.close();
}
