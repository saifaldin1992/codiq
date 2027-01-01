/**
 * A stand-in for Sentry on this machine: what the real SDK sends is read here, whole, as it left.
 */
import { createServer } from "node:http";
import { gunzipSync } from "node:zlib";

const items = (body) =>
  body
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line));

export async function sentryReceiver() {
  const faults = [];
  const checkIns = [];
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const packed = request.headers["content-encoding"] === "gzip";
    for (const item of items((packed ? gunzipSync(body) : body).toString())) {
      if (item.exception) faults.push(item);
      if (item.monitor_slug) checkIns.push(item);
    }
    response.writeHead(200).end("{}");
  }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));

  /** Waits for a fault that is what `wanted` asks. */
  async function arrived(wanted, within = 15_000) {
    const until = Date.now() + within;
    for (;;) {
      const found = faults.find(wanted);
      if (found) return found;
      if (Date.now() > until)
        throw new Error(`nothing like it was reported: ${JSON.stringify(faults.map(placeOf))}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  const dsn = `http://key@127.0.0.1:${server.address().port}/1`;
  return { dsn, faults, checkIns, arrived, close: () => server.close() };
}

/** Where a fault was: its last frame in our own code. */
export function placeOf(fault) {
  const frames = fault.exception.values.at(-1).stacktrace?.frames ?? [];
  const own = frames.filter((frame) => frame.in_app).at(-1);
  return own ? `${own.filename}:${own.lineno}` : null;
}
