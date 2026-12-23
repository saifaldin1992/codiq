/**
 * The storefront's one JSON call and its error, split out of storefront-api.ts so the call and
 * the shapes it returns live apart. Identical reads in flight are sent once (video tip #3,
 * request-dedupe.ts); storefront-api.ts re-exports both names, so no caller changes.
 */
import { t } from "@/i18n";
import { ConnectionError, exchange, type RequestOptions } from "./net";
import { onceInFlight } from "./request-dedupe";
import type { ApiErrorCode } from "./storefront-error-codes";

export class StorefrontApiError extends Error {
  /** What the server merged into its `error` object beside code and message (PG-2). */
  readonly details: Record<string, unknown>;
  constructor(
    public status: number,
    public code: ApiErrorCode,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.details = details ?? {};
  }
}

export function storefrontRequest<T>(url: string, init?: RequestOptions): Promise<T> {
  return onceInFlight(url, init, () => sendStorefront<T>(url, init));
}

async function sendStorefront<T>(url: string, init?: RequestOptions): Promise<T> {
  // JSON content type applies to string bodies only — a FormData body (the
  // prescription upload) must keep its browser-set multipart boundary.
  const { ok, status, payload } = await exchange<T>(url, {
    ...init,
    headers: {
      ...(typeof init?.body === "string" ? { "content-type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  }).catch((error: unknown) => {
    if (!(error instanceof ConnectionError)) throw error;
    throw new StorefrontApiError(0, "UNKNOWN", error.message);
  });
  if (ok) return payload;
  const {
    code,
    message,
    requestId: _requestId,
    ...details
  } = ((payload as Refused)?.error ?? {}) as { code?: string; message?: string } & Record<
    string,
    unknown
  >;
  throw new StorefrontApiError(
    status,
    (code as ApiErrorCode) ?? "UNKNOWN",
    message ?? t("storefront.request.failed"),
    details
  );
}
type Refused = { error?: object } | null;
