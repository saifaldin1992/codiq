/**
 * ق-347 — A STORAGE SERVER THAT NEVER ANSWERS MUST NOT HOLD A REQUEST FOREVER.
 *
 * A local TCP server accepts the connection and then says nothing. Before the
 * fix the S3 client had no request timeout, so `getProductImageBytes` waited
 * as long as the socket stayed open — a request, a worker slot, gone. Now it
 * must fail within the configured deadline (retries included).
 */
import assert from "node:assert/strict";
import net from "node:net";

const sockets = new Set();
const server = net.createServer((socket) => {
  sockets.add(socket);
  socket.on("error", () => {});
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();

process.env.PRODUCT_S3_ENDPOINT = `http://127.0.0.1:${port}`;
process.env.PRODUCT_S3_BUCKET = "probe";
process.env.PRODUCT_S3_ACCESS_KEY_ID = "probe";
process.env.PRODUCT_S3_SECRET_ACCESS_KEY = "probe";
process.env.CODIQ_S3_REQUEST_TIMEOUT_MS = "300";

const { getProductImageBytes, client } = await import("../src/services/storage/bucket.ts");

const started = Date.now();
const outcome = await Promise.race([
  getProductImageBytes("probe/key.webp").then(
    () => "answered",
    () => "rejected"
  ),
  new Promise((resolve) => setTimeout(() => resolve("hung"), 8_000).unref()),
]);
assert.equal(outcome, "rejected", "a silent storage server must time out, not hang");
assert.ok(Date.now() - started < 8_000);

const config = {
  endpoint: process.env.PRODUCT_S3_ENDPOINT,
  region: "us-east-1",
  bucket: "probe",
  accessKeyId: "probe",
  secretAccessKey: "probe",
};
assert.equal(client(config), client(config), "one client per configuration, not one per call");

for (const socket of sockets) socket.destroy();
server.close();
console.log(JSON.stringify({ test: "s3-timeout", status: "passed" }));
process.exit(0);
