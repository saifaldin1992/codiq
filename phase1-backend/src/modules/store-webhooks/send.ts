/**
 * ق-331 — one signed POST. The signature follows the scheme Stripe published and most receivers
 * already know how to check: `Codiq-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">`.
 * The time is inside what is signed, so a captured request replayed later is told apart by its
 * age; the receiver compares in constant time and refuses anything older than five minutes.
 *
 * Ten seconds to answer, no redirects followed (a 3xx is a failure, not an invitation), and at
 * most 2 KB of the answer read — enough to show the merchant why it failed.
 */
import { createHmac } from "node:crypto";
import https from "node:https";
import { isIP } from "node:net";
import { guardedLookup, isInternalAddress, webhookTestHost } from "./address.js";

const TIMEOUT_MS = 10_000;
const MAX_ANSWER_BYTES = 2048;

function signature(secret: string, body: string, at: Date) {
  const t = Math.floor(at.getTime() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return `t=${t},v1=${v1}`;
}

type SendResult = { ok: boolean; status: number | null; error: string | null };

export function postSigned(
  url: string,
  secret: string,
  headers: Record<string, string>,
  body: string,
  now = new Date()
): Promise<SendResult> {
  const target = new URL(url);
  const testHost = webhookTestHost();
  const allowHost = target.host === testHost ? target.hostname : null;
  // A number skips the lookup, so it is judged here (saving refuses numbers already).
  const literal = target.hostname.replace(/^\[|\]$/g, "");
  if (!allowHost && isIP(literal) !== 0 && isInternalAddress(literal))
    return Promise.resolve({ ok: false, status: null, error: "عنوان داخليّ مرفوض" });
  return new Promise((resolve) => {
    const request = https.request(
      target,
      {
        method: "POST",
        lookup: guardedLookup(allowHost) as never,
        timeout: TIMEOUT_MS,
        headers: {
          "content-type": "application/json",
          "user-agent": "Codiq-Webhooks/1",
          "content-length": Buffer.byteLength(body).toString(),
          "codiq-signature": signature(secret, body, now),
          ...headers,
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        let read = 0;
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => {
          if (read < MAX_ANSWER_BYTES) chunks.push(chunk.subarray(0, MAX_ANSWER_BYTES - read));
          read += chunk.length;
        });
        response.on("end", () => {
          const ok = status >= 200 && status < 300;
          const text = Buffer.concat(chunks).toString("utf8").slice(0, 300);
          resolve({ ok, status, error: ok ? null : `HTTP ${status}${text ? `: ${text}` : ""}` });
        });
        response.on("error", (error) => resolve({ ok: false, status, error: error.message }));
      }
    );
    request.on("timeout", () => request.destroy(new Error("لم يُجب خلال ١٠ ثوانٍ")));
    request.on("error", (error: NodeJS.ErrnoException) =>
      resolve({
        ok: false,
        status: null,
        error: error.code === "WEBHOOK_INTERNAL_ADDRESS" ? "عنوان داخليّ مرفوض" : error.message,
      })
    );
    request.end(body);
  });
}
