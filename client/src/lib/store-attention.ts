/**
 * Ideas study ل-1/ل-2 — what waits on the store (new orders, return requests, support tickets,
 * unread customer messages, requests to delete a shopper's data, stopped webhooks): the menu's
 * dots and the top bar's «يحتاج متابعة» read the SAME
 * numbers, so they are held once per store here and every reader subscribes. A page change
 * refreshes them (the merchant may just have read what was waiting), as does a minute's wait. A
 * hidden tab asks for nothing, and once when it is shown again (G-08); requests already on their
 * way are shared, never repeated.
 */
import { useEffect, useSyncExternalStore } from "react";
import { dashboardApi } from "@/lib/dashboard-api";

type AttentionKey =
  "orders" | "unconfirmed" | "returns" | "tickets" | "messages" | "privacy" | "webhooks";
export type AttentionCounts = Partial<Record<AttentionKey, number>>;

/** Where each number leads — the screen whose list it counts. */
export const ATTENTION_PATHS: Record<AttentionKey, string> = {
  orders: "/merchant/dashboard/orders/action-needed",
  unconfirmed: "/merchant/dashboard/orders/unconfirmed", // ق-473
  returns: "/merchant/dashboard/orders/returns",
  tickets: "/merchant/dashboard/orders/support-tickets",
  messages: "/merchant/dashboard/orders/messages",
  privacy: "/merchant/dashboard/settings/privacy", // ق-505
  webhooks: "/merchant/dashboard/settings/webhooks", // ق-568
};

export const ATTENTION_KEYS = Object.keys(ATTENTION_PATHS) as AttentionKey[];

/** The number for a menu path, when that path is one of them. */
export function attentionForPath(counts: AttentionCounts | null, path: string) {
  const key = ATTENTION_KEYS.find((candidate) => ATTENTION_PATHS[candidate] === path);
  return key ? (counts?.[key] ?? 0) : 0;
}

/** The unconfirmed are among `orders` already: they are not counted twice. */
export const attentionTotal = (counts: AttentionCounts | null) =>
  ATTENTION_KEYS.filter((key) => key !== "unconfirmed").reduce(
    (sum, key) => sum + (counts?.[key] ?? 0),
    0
  );

const held = new Map<string, AttentionCounts | null>();
const pending = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

function refresh(storeSlug: string) {
  const running = pending.get(storeSlug);
  if (running) return running;
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/attention`;
  const request = dashboardApi<{ counts: AttentionCounts }>(url, { background: true })
    .then((answer) => held.set(storeSlug, answer.counts))
    .catch(() => held.set(storeSlug, null)) // no dots rather than a wrong one
    .then(() => {
      pending.delete(storeSlug);
      listeners.forEach((listener) => listener());
    });
  pending.set(storeSlug, request);
  return request;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The store's waiting counts; `location` is the page on screen, so a page change refreshes. */
export function useStoreAttention(storeSlug: string | undefined, location: string) {
  const counts = useSyncExternalStore(subscribe, () =>
    storeSlug ? (held.get(storeSlug) ?? null) : null
  );
  useEffect(() => {
    if (!storeSlug) return;
    void refresh(storeSlug);
  }, [storeSlug, location]);
  useEffect(() => {
    if (!storeSlug) return;
    const again = () => void (document.hidden || refresh(storeSlug));
    const timer = window.setInterval(again, 60_000);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, [storeSlug]);
  return counts;
}
