/**
 * ق-570 — one POST to Meta's Conversions API, with the merchant's own key. The key travels in the
 * body, never in an address, so no log of addresses ever holds it.
 */
import { openSecret } from "../../auth/secret-box.js";
import { logger } from "../../logging/logger.js";
import type { MetaAccess } from "../../services/meta-purchases-access.js";
import type { MetaEvent } from "./events.js";

const API = "https://graph.facebook.com/v27.0";
const TIMEOUT_MS = 10_000;

/** Why Meta refused, for the merchant; null: it did not answer, or asked us to come back later. */
type Refusal = "key" | "pixel" | "other" | null;
type MetaAnswer = { ok: true } | { ok: false; refusal: Refusal };

/** The suites' own receiver, honoured outside production only. */
function apiBase(environment: NodeJS.ProcessEnv = process.env): string {
  if (environment.NODE_ENV === "production") return API;
  return environment.CODIQ_META_TEST_URL?.trim() || API;
}

const BAD_KEY = [102, 190];
const LATER = [1, 2, 4, 17, 32, 613];
/** Its key has no right to this pixel, or there is no such pixel. */
const notHisPixel = (code: number, subcode: number) =>
  code === 10 || (code >= 200 && code < 300) || (code === 100 && subcode === 33);

function refusalOf(status: number, code: number, subcode: number): Refusal {
  if (BAD_KEY.includes(code)) return "key";
  if (status >= 500 || status === 429 || LATER.includes(code)) return null;
  return notHisPixel(code, subcode) ? "pixel" : "other";
}

export async function postToMeta(access: MetaAccess, events: MetaEvent[]): Promise<MetaAnswer> {
  const { pixelId, keySealed, testCode } = access;
  const response = await fetch(`${apiBase()}/${pixelId}/events`, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      data: events,
      access_token: openSecret("meta-purchases-key", keySealed),
      ...(testCode ? { test_event_code: testCode } : {}),
    }),
  }).catch(() => null);
  if (!response) return { ok: false, refusal: null };
  if (response.ok) return { ok: true };
  const said = await response.json().catch(() => null);
  const code = Number(said?.error?.code) || 0;
  const subcode = Number(said?.error?.error_subcode) || 0;
  logger.info("meta_purchase.refused", { status: response.status, code, subcode });
  return { ok: false, refusal: refusalOf(response.status, code, subcode) };
}
