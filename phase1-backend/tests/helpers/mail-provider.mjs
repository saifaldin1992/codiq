/**
 * A mail provider on loopback that keeps its side of the bargain: one POST /emails, one delivery
 * per idempotency key, and the documented refusals. `mode` says how it behaves right now:
 *
 *   up       takes the message and answers
 *   down     answers 503 and takes nothing
 *   cut      takes the message, then drops the connection before answering
 *   refuse   says this one message is not valid (422)
 */
import { createServer } from "node:http";

export async function startMailProvider() {
  const provider = { mode: "up", delivered: [], requests: 0 };
  const byKey = new Map();
  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      provider.requests += 1;
      const answer = (status, body) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(JSON.stringify(body));
      };
      if (provider.mode === "down") return answer(503, { name: "service_unavailable" });
      if (provider.mode === "refuse") return answer(422, { name: "validation_error" });
      const body = Buffer.concat(chunks).toString("utf8");
      const key = request.headers["idempotency-key"];
      const before = key ? byKey.get(key) : undefined;
      if (before !== undefined && before !== body)
        return answer(409, { name: "invalid_idempotent_request" });
      if (before === undefined) {
        const { to, subject } = JSON.parse(body);
        provider.delivered.push({ to: to[0], subject, key });
        if (key) byKey.set(key, body);
      }
      if (provider.mode === "cut") return request.socket.destroy();
      answer(200, { id: "accepted" });
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  provider.endpoint = `http://127.0.0.1:${server.address().port}`;
  provider.close = () => new Promise((resolve) => server.close(resolve));
  return provider;
}
