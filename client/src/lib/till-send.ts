/**
 * ق-142, ق-520 — one sale on its way from the till's queue (./till-queue.ts) to the server, and
 * one tab at a time doing it: two tabs of one till hold the same queue.
 */
import { t } from "@/i18n";
import type { QueueRecord, QueueResult, QueueShortfall } from "./till-queue";

export type AttemptOutcome =
  | { kind: "success"; result: QueueResult }
  | { kind: "network" }
  | { kind: "http"; status: number; code: string; message: string };

const FETCH_TIMEOUT_MS = 4000;

type Reply = {
  order?: { orderNumber?: string };
  replayed?: boolean;
  shortfalls?: QueueShortfall[];
  error?: { code?: string; message?: string };
} | null;

/** Runs when no other tab of this till is sending. */
export async function sendAlone<T>(slug: string, send: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  return locks ? locks.request(`codiq-till-send:${slug}`, send) : send();
}

/** HTTP 200 (replayed:true) and 201 are BOTH success: a replay is a sale whose answer was lost. */
function readReply(response: Response, reply: Reply): AttemptOutcome {
  if (response.ok) {
    const orderNumber = reply?.order?.orderNumber;
    if (typeof orderNumber !== "string") return { kind: "network" };
    const shortfalls = reply?.shortfalls ?? [];
    return { kind: "success", result: { orderNumber, replayed: !!reply?.replayed, shortfalls } };
  }
  if (response.status >= 500) return { kind: "network" };
  const { code, message } = reply?.error ?? {};
  return {
    kind: "http",
    status: response.status,
    code: typeof code === "string" ? code : "",
    message: typeof message === "string" && message ? message : t("till.notDone"),
  };
}

/** ق-560: `kept`, a sale that waited on this till, is written whatever the month has left. */
export async function sendSale(
  slug: string,
  record: QueueRecord,
  kept: boolean
): Promise<AttemptOutcome> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const url = `/api/merchant/stores/${encodeURIComponent(slug)}/pos/tickets`;
    const response = await fetch(kept ? `${url}?kept=1` : url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: record.payload,
      signal: controller.signal,
    });
    return readReply(response, (await response.json().catch(() => null)) as Reply);
  } catch {
    // Abort (~4s) and TypeError both mean the server is unreachable — the 'offline' conclusion.
    // Aborting a request the server still completes is safe: the retry replays the same ticketId.
    return { kind: "network" };
  } finally {
    window.clearTimeout(timer);
  }
}
