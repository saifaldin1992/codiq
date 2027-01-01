/**
 * A mail provider on loopback that keeps its side of the bargain: one POST /emails, one delivery
 * per idempotency key, and the documented refusals. `mode` says how it behaves right now:
 *
 *   up       takes the message and answers
 *   down     answers 503 and takes nothing
 *   busy     answers 429 and says when to come back (`comeBackIn`, seconds)
 *   cut      takes the message, then drops the connection before answering
 *   cut once the same, for one message, and is up after it
 *   refuse   says this one message is not valid (422)
 *   silent   takes nothing and never answers
 *   holding  says it is still working on this very message (409)
 *   spent    says the day's messages are used up (429)
 *
 * Each delivery has a number of its own, and the same key is answered with the same number.
 * `used` is the day's count the free plan says with every answer; null for a plan that has no day.
 */
import { createServer } from "node:http";

export async function startMailProvider() {
  const provider = { mode: "up", delivered: [], requests: 0, used: null };
  const byKey = new Map();
  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      provider.requests += 1;
      const answer = (status, body, headers = {}) => {
        const day = provider.used === null ? {} : { "x-resend-daily-quota": provider.used };
        response.writeHead(status, { "content-type": "application/json", ...day, ...headers });
        response.end(JSON.stringify(body));
      };
      if (provider.mode === "down") return answer(503, { name: "service_unavailable" });
      if (provider.mode === "spent") return answer(429, { name: "daily_quota_exceeded" });
      if (provider.mode === "busy")
        return answer(
          429,
          { name: "rate_limit_exceeded" },
          { "retry-after": String(provider.comeBackIn) }
        );
      if (provider.mode === "refuse") return answer(422, { name: "validation_error" });
      if (provider.mode === "silent") return;
      if (provider.mode === "holding")
        return answer(409, { name: "concurrent_idempotent_requests" });
      const body = Buffer.concat(chunks).toString("utf8");
      const key = request.headers["idempotency-key"];
      const before = key ? byKey.get(key) : undefined;
      if (before !== undefined && before.body !== body)
        return answer(409, { name: "invalid_idempotent_request" });
      if (before === undefined) {
        const { to, subject, text } = JSON.parse(body);
        provider.delivered.push({ to: to[0], subject, text, key });
        if (key) byKey.set(key, { body, id: `accepted-${provider.delivered.length}` });
      }
      const id = byKey.get(key)?.id ?? `accepted-${provider.delivered.length}`;
      if (provider.mode === "cut once") provider.mode = "up";
      else if (provider.mode !== "cut") return answer(200, { id });
      request.socket.destroy();
    });
  });
  await listen(server, provider);
  return provider;
}

async function listen(server, provider) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  provider.endpoint = `http://127.0.0.1:${server.address().port}`;
  provider.close = () => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
}

/**
 * The second sender (Cloudflare Email Service) on loopback: no idempotency key, one delivery per
 * accepted request. `mode`: up, down (503), bounced (the recipient's server returned it), silent.
 */
export async function startSecondSender() {
  const provider = { mode: "up", delivered: [], requests: [] };
  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const message = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const { authorization } = request.headers;
      provider.requests.push({ path: request.url, authorization, message });
      const answer = (status, body) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(JSON.stringify(body));
      };
      if (provider.mode === "silent") return;
      if (provider.mode === "down") {
        const errors = [{ code: 10100, message: "email.sending.error.authentication.upstream" }];
        return answer(503, { success: false, errors, result: null });
      }
      const bounced = provider.mode === "bounced";
      if (!bounced) provider.delivered.push(message);
      answer(200, {
        success: true,
        errors: [],
        result: {
          message_id: "<accepted@codiq.test>",
          delivered: bounced ? [] : [message.to],
          permanent_bounces: bounced ? [message.to] : [],
          queued: [],
          suppressed_recipients: [],
        },
      });
    });
  });
  await listen(server, provider);
  return provider;
}
