/**
 * The dashboards' JSON call: same-origin cookies, a JSON body, and the server's Arabic message
 * as the error. Review batch 7 found this function copied into 53 screens; the screens move
 * onto it as they are touched (batch 13 finishes the rest).
 */
export async function dashboardApi<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
  return body as T;
}

/** The server's Arabic message from an error body, or a plain fallback. */
export function apiErrorText(payload: unknown) {
  if (typeof payload === "object" && payload && "error" in payload) {
    const error = (payload as { error?: { message?: string } }).error;
    return error?.message ?? "تعذر إتمام العملية.";
  }
  return "تعذر إتمام العملية.";
}

/** Like `dashboardApi`, but `init` goes as given — a FormData upload sets its own type. */
export async function dashboardFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin", ...init });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(apiErrorText(payload));
  return payload as T;
}
