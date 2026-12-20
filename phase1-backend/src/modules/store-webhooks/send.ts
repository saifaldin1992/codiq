/**
 * ق-331 — one signed POST. The signature follows the scheme Stripe published and most receivers
 * already know how to check: `Codiq-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">`.
 * The time is inside what is signed, so a captured request replayed later is told apart by its
 * age; the receiver compares in constant time and refuses anything older than five minutes.
 *
 * Ten seconds of silence ends it, and so does fifteen seconds in all (review 12-20: the ten alone
 * were an IDLE timeout, so a receiver dripping a byte at a time held the sweep as long as it
 * liked). No redirects followed (a 3xx is a failure, not an invitation), and the answer is cut
 * once 2 KB are read — enough to show the merchant why it failed, and an endless stream ends there.
 */
import { createHmac } from "node:crypto";
import type { IncomingMessage } from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { guardedLookup, isInternalAddress, webhookTestHost } from "./address.js";

const TIMEOUT_MS = 10_000;
const DEADLINE_MS = 15_000;
const MAX_ANSWER_BYTES = 2048;

function signature(secret: string, body: string, at: Date) {
  const t = Math.floor(at.getTime() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return `t=${t},v1=${v1}`;
}

type SendResult = { ok: boolean; status: number | null; error: string | null };

/** Reads at most 2 KB of the answer, then settles; the rest is never read. */
function readAnswer(response: IncomingMessage, resolve: (result: SendResult) => void) {
  const status = response.statusCode ?? 0;
  const ok = status >= 200 && status < 300;
  let read = 0;
  const chunks: Buffer[] = [];
  const answer = () => {
    const text = Buffer.concat(chunks).toString("utf8").slice(0, 300);
    resolve({ ok, status, error: ok ? null : `HTTP ${status}${text ? `: ${text}` : ""}` });
  };
  response.on("data", (chunk: Buffer) => {
    chunks.push(chunk.subarray(0, Math.max(0, MAX_ANSWER_BYTES - read)));
    read += chunk.length;
    if (read < MAX_ANSWER_BYTES) return;
    answer();
    response.destroy();
  });
  response.on("end", answer);
  response.on("error", (error) => resolve({ ok: false, status, error: error.message }));
}

export function postSigned(
  url: string,
  secret: string,
  headers: Record<string, string>,
  body: string,
  now = new Date(),
  deadlineMs = DEADLINE_MS
): Promise<SendResult> {
  const target = new URL(url);
  const testHost = webhookTestHost();
  const allowHost = target.host === testHost ? target.hostname : null;
  // A number skips the lookup, so it is judged here (saving refuses numbers already).
  const literal = target.hostname.replace(/^\[|\]$/g, "");
  if (!allowHost && isIP(literal) !== 0 && isInternalAddress(literal))
    return Promise.resolve({ ok: false, status: null, error: "عنوان داخليّ مرفوض" });
  return new Promise((done) => {
    let settled = false;
    const resolve = (result: SendResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      done(result);
    };
    const deadline = setTimeout(
      () => request.destroy(new Error("لم يكتمل الردّ خلال ١٥ ثانية")),
      deadlineMs
    );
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
      (response) => readAnswer(response, resolve)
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
