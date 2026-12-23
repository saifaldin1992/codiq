/** What a message and its provider say to each other outside the text. */

/**
 * The inbox's own «إلغاء الاشتراك» button (RFC 8058): the reader's mail service posts to the
 * address, with no page and no sign-in. A reader whose mail app opens it instead gets our page.
 */
export const unsubscribeHeaders = (address: string | undefined): Record<string, string> =>
  address
    ? {
        "List-Unsubscribe": `<${address}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      }
    : {};

/** «Come back after …», in seconds or as a date; empty when the provider did not say. */
export function comeBack(response: Response, now = Date.now()): { retryAfterMs?: number } {
  const said = response.headers.get("retry-after")?.trim();
  if (!said) return {};
  const wait = /^\d+$/.test(said) ? Number(said) * 1000 : Date.parse(said) - now;
  return wait > 0 ? { retryAfterMs: wait } : {};
}
