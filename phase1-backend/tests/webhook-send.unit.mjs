/**
 * Review 12-20 — two holes in the outbound webhook (ق-331), each seen open before the fix.
 *
 *   1. The internal-address list knew IPv4-mapped addresses (BlockList judges those by the IPv4
 *      rules) but not the other prefixes that embed an IPv4 address: NAT64 (64:ff9b::/96 and
 *      64:ff9b:1::/48), IPv4-compatible (::/96) and 6to4 (2002::/16). A merchant's own DNS can
 *      answer an AAAA in any of them, and a translator on the path delivers it to 169.254.169.254.
 *   2. The ten seconds were an IDLE timeout. A receiver that answers one byte every few seconds,
 *      or streams without end, held the sweep's connection for as long as it liked. Now there is
 *      a deadline for the whole exchange, and the answer is cut once 2 KB are read.
 *
 * Run: pnpm webhook-send:unit
 */
import assert from "node:assert/strict";
import { startRawSelfSignedServer } from "./helpers/self-signed-https.mjs";

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const { isInternalAddress } = await import("../src/modules/store-webhooks/address.ts");

for (const address of [
  "::ffff:7f00:1", // 127.0.0.1
  "::ffff:a9fe:a9fe", // 169.254.169.254
  "::ffff:c0a8:101", // 192.168.1.1
  "64:ff9b::a9fe:a9fe", // NAT64 → 169.254.169.254
  "64:ff9b:1::a00:1", // local-use NAT64
  "::a00:1", // IPv4-compatible (deprecated) 10.0.0.1
  "2002:a9fe:a9fe::1", // 6to4 → 169.254.169.254
])
  assert.equal(isInternalAddress(address), true, `${address} must count as internal`);
for (const address of ["2606:4700:4700::1111", "8.8.8.8", "2a00:1450:4001:80b::200e"])
  assert.equal(isInternalAddress(address), false, `${address} is public`);

const drip = await startRawSelfSignedServer((request, response) => {
  request.resume();
  response.writeHead(200, { "content-type": "text/plain" });
  const timer = setInterval(() => response.write("."), 200); // never idle, never done
  response.on("close", () => clearInterval(timer));
});
const flood = await startRawSelfSignedServer((request, response) => {
  request.resume();
  response.writeHead(200, { "content-type": "text/plain" });
  const chunk = "x".repeat(1024);
  const timer = setInterval(() => response.write(chunk), 5); // endless stream
  response.on("close", () => clearInterval(timer));
});

try {
  process.env.CODIQ_WEBHOOK_TEST_HOST = drip.host;
  const { postSigned } = await import("../src/modules/store-webhooks/send.ts");
  let started = Date.now();
  const dripped = await postSigned(`https://${drip.host}/hook`, "s".repeat(32), {}, "{}", new Date(), 1500);
  const dripMs = Date.now() - started;
  assert.ok(dripMs < 4000, `a dripping receiver must be cut at the deadline (took ${dripMs} ms)`);
  assert.equal(dripped.ok, false);

  process.env.CODIQ_WEBHOOK_TEST_HOST = flood.host;
  started = Date.now();
  const flooded = await postSigned(`https://${flood.host}/hook`, "s".repeat(32), {}, "{}");
  const floodMs = Date.now() - started;
  assert.ok(floodMs < 4000, `an endless answer must stop being read at 2 KB (took ${floodMs} ms)`);
  assert.equal(flooded.status, 200);
  assert.equal(flooded.ok, true, "a 2xx is delivered even if the body is cut");
  console.log(JSON.stringify({ suite: "webhook-send", ok: true, dripMs, floodMs }));
} finally {
  await drip.close();
  await flood.close();
}
