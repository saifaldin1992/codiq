/**
 * The dashboards' JSON call: same-origin cookies, a JSON body, and the server's Arabic message
 * as the error. Review batch 7 found this function copied into 53 screens; D-52 (phase 21-أ)
 * moved the last seventeen, each with its own error class, onto this one.
 *
 * The error is a DashboardApiError: the status, the server's code (REQUEST_FAILED when it sent
 * none) and the rest of its error object as `details`, so a screen can tell «not allowed» from
 * «not found». A screen may name its own fallback for a reply with no message.
 */
import { t } from "@/i18n";
import { ConnectionError, exchange, type RequestOptions } from "./net";
import { onceInFlight } from "./request-dedupe";

export class DashboardApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "DashboardApiError";
  }
}

type Sent = { json?: boolean; fallback?: string };

async function send<T>(url: string, init: RequestOptions | undefined, sent: Sent) {
  const headers = sent.json
    ? { "content-type": "application/json", ...(init?.headers ?? {}) }
    : null;
  const { ok, status, payload } = await exchange<T>(url, {
    ...init,
    ...(headers ? { headers } : {}),
  }).catch((error: unknown) => {
    if (!(error instanceof ConnectionError)) throw error; // the screen cancelled its own read
    throw new DashboardApiError(0, "NETWORK", error.message);
  });
  if (!ok) {
    const { code, message, ...details } = ((payload as { error?: object } | null)?.error ??
      {}) as Record<string, unknown>;
    throw new DashboardApiError(
      status,
      typeof code === "string" ? code : "REQUEST_FAILED",
      typeof message === "string" ? message : (sent.fallback ?? t("net.failed")),
      details
    );
  }
  return payload;
}

export function dashboardApi<T>(url: string, init?: RequestOptions, fallback?: string): Promise<T> {
  return onceInFlight(url, init, () => send<T>(url, init, { json: true, fallback }));
}

/** ق-386 — one of the two by what is sent: a FormData upload as given, the rest as JSON. */
export const dashboardCall = <T>(url: string, init?: RequestOptions): Promise<T> =>
  init?.body instanceof FormData ? dashboardFetch<T>(url, init) : dashboardApi<T>(url, init);

/** The server's Arabic message from an error body, or a plain fallback. */
export function apiErrorText(payload: unknown) {
  if (typeof payload === "object" && payload && "error" in payload) {
    const error = (payload as { error?: { message?: string } }).error;
    return error?.message ?? "تعذر إتمام العملية.";
  }
  return "تعذر إتمام العملية.";
}

/** Like `dashboardApi`, but `init` goes as given — a FormData upload sets its own type. */
export function dashboardFetch<T>(url: string, init?: RequestOptions, fallback?: string) {
  return onceInFlight(url, init, () => send<T>(url, init, { fallback }));
}

/** What a caught failure says to the person: our own sentences as they are, never the browser's. */
export const failureText = (error: unknown, fallback = t("net.failed")): string =>
  error instanceof Error && !(error instanceof TypeError) && error.message.trim()
    ? error.message
    : fallback;
