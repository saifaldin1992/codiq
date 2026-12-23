import type { ThreadApi, ThreadPayload } from "./types";
import { dashboardApi } from "@/lib/dashboard-api";
import type { RequestOptions } from "@/lib/net";

/** A JSON request on the page's own origin; a failure throws the server's Arabic message. */
export const jsonCall = <T>(url: string, init?: RequestOptions) => dashboardApi<T>(url, init);

type Caller = <T>(url: string, init?: RequestOptions) => Promise<T>;

/** Which conversation, from which side — each side has its own address and its own session. */
type ThreadRoute =
  | { side: "market"; id: string }
  | { side: "storefront"; storeSlug: string; id: string }
  | { side: "store"; storeSlug: string; id: string };

/** The three addresses written out in full, so the route guard sees who calls what. */
function conversationUrl(route: ThreadRoute): string {
  const id = encodeURIComponent(route.id);
  if (route.side === "market") {
    const url = `/api/market/messages/${id}`;
    return url;
  }
  const slug = encodeURIComponent(route.storeSlug);
  if (route.side === "store") {
    const url = `/api/merchant/stores/${slug}/messages/${id}`;
    return url;
  }
  const url = `/api/store/${slug}/account/messages/${id}`;
  return url;
}

/**
 * The thread operations every side shares, on its own conversation URL and through its own caller
 * (the market's `accountCall` keeps its session handling; the others use `jsonCall`).
 */
export function threadCalls(route: ThreadRoute, call: Caller = jsonCall): ThreadApi {
  const url = conversationUrl(route);
  return {
    // One page and its `nextCursor`; MessageThread.tsx follows the cursor for «رسائل أقدم».
    // «?after=» asks whether anything new came, over and over: its failure shows no bar.
    load: (query) =>
      call<ThreadPayload>(`${url}${query}`, { background: query.startsWith("?after") }),
    send: (input) => call(url, { method: "POST", body: JSON.stringify(input) }),
    remove: (messageId) =>
      call(`${url}/messages/${encodeURIComponent(messageId)}`, { method: "DELETE" }),
    block: (on) => call(`${url}/block`, { method: on ? "POST" : "DELETE" }),
    close: () => call(`${url}/close`, { method: "POST" }),
    mute: (muted) => call(`${url}/mute`, { method: "PUT", body: JSON.stringify({ muted }) }),
    report: (messageId, input) =>
      call(`${url}/messages/${encodeURIComponent(messageId)}/report`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    escalate: (reason) =>
      call(`${url}/escalate`, { method: "POST", body: JSON.stringify({ reason }) }),
    rate: (input) => call(`${url}/rating`, { method: "POST", body: JSON.stringify(input) }),
  };
}
