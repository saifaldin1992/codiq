/**
 * ق-322 — a browser and its push service, for the suites. `browserKeys()` makes the keys a real
 * browser hands over; `startFakePushService()` is an https push service on a free port (a
 * self-signed certificate, so the suite trusts it by NODE_TLS_REJECT_UNAUTHORIZED) that keeps
 * every request it is sent, answers 410 for an endpoint marked gone, and DECRYPTS each body with
 * the browser's private key (RFC 8291 / RFC 8188, written out here) — so a test reads exactly what
 * the phone would show, and a message the browser could not decrypt fails the test.
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";

const b64url = (buffer) => Buffer.from(buffer).toString("base64url");

export function browserKeys() {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { ecdh, auth, p256dh: b64url(ecdh.getPublicKey()), authKey: b64url(auth) };
}

/** aes128gcm, one record: salt(16) rs(4) idlen(1) keyid(65) ciphertext. */
export function decryptPush(body, keys) {
  const salt = body.subarray(0, 16);
  const idLength = body[20];
  const senderPublic = body.subarray(21, 21 + idLength);
  const cipher = body.subarray(21 + idLength);
  const shared = keys.ecdh.computeSecret(senderPublic);
  const info = Buffer.concat([
    Buffer.from("WebPush: info\0"),
    keys.ecdh.getPublicKey(),
    senderPublic,
  ]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", shared, keys.auth, info, 32));
  const derive = (label, length) =>
    Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from(label), length));
  const decipher = crypto.createDecipheriv(
    "aes-128-gcm",
    derive("Content-Encoding: aes128gcm\0", 16),
    derive("Content-Encoding: nonce\0", 12)
  );
  decipher.setAuthTag(cipher.subarray(cipher.length - 16));
  const padded = Buffer.concat([
    decipher.update(cipher.subarray(0, cipher.length - 16)),
    decipher.final(),
  ]);
  let end = padded.length - 1;
  while (end > 0 && padded[end] === 0) end -= 1;
  if (padded[end] !== 2) throw new Error("not the last record of an aes128gcm message");
  return JSON.parse(padded.subarray(0, end).toString("utf8"));
}

export async function startFakePushService() {
  const dir = mkdtempSync(join(tmpdir(), "codiq-push-"));
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:prime256v1",
      "-nodes",
      "-keyout",
      join(dir, "key.pem"),
      "-out",
      join(dir, "cert.pem"),
      "-days",
      "1",
      "-subj",
      "/CN=127.0.0.1",
    ],
    { stdio: "ignore" }
  );
  const received = [];
  const gone = new Set();
  const server = https.createServer(
    { key: readFileSync(join(dir, "key.pem")), cert: readFileSync(join(dir, "cert.pem")) },
    (request, response) => {
      const chunks = [];
      request.on("data", (chunk) => chunks.push(chunk));
      request.on("end", () => {
        received.push({ path: request.url, headers: request.headers, body: Buffer.concat(chunks) });
        response.writeHead(gone.has(request.url) ? 410 : 201).end();
      });
    }
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const host = `127.0.0.1:${server.address().port}`;
  return {
    host,
    endpoint: (name) => `https://${host}/push/${name}`,
    received,
    markGone: (name) => gone.add(`/push/${name}`),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

/** A shopper's phone, subscribed at the fake service under `name`; `marketing` is his yes to offers. */
export function subscribeShopperPhone(prisma, push, keys, name, shopper, marketing) {
  return prisma.pushSubscription.create({
    data: {
      endpoint: push.endpoint(name),
      p256dh: keys[name].p256dh,
      authKey: keys[name].authKey,
      shopperId: shopper.id,
      marketing,
    },
  });
}
