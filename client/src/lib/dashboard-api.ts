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
