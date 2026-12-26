/** Every action's URL written out per side, so each route has a visible caller. */
export function ticketPaths(kind: "store" | "platform", storeSlug: string, id: string) {
  const slug = encodeURIComponent(storeSlug);
  return kind === "store"
    ? {
        detail: `/api/merchant/stores/${slug}/support-tickets/${id}`,
        replies: `/api/merchant/stores/${slug}/support-tickets/${id}/replies`,
        status: `/api/merchant/stores/${slug}/support-tickets/${id}/status`,
        attach: `/api/merchant/stores/${slug}/support-tickets/${id}/attachments`,
        image: (a: string) => `/api/merchant/stores/${slug}/support-tickets/${id}/attachments/${a}`,
        escalate: null,
        close: null,
      }
    : {
        detail: `/api/platform/market/support-tickets/${id}`,
        replies: `/api/platform/market/support-tickets/${id}/replies`,
        status: null,
        attach: null,
        image: (a: string) => `/api/platform/market/support-tickets/${id}/attachments/${a}`,
        escalate: `/api/platform/market/support-tickets/${id}/escalate`,
        close: `/api/platform/market/support-tickets/${id}/close`,
      };
}
