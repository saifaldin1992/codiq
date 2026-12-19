/**
 * The storefront's one JSON call and its error, split out of storefront-api.ts so the call and
 * the shapes it returns live apart. Identical reads in flight are sent once (video tip #3,
 * request-dedupe.ts); storefront-api.ts re-exports both names, so no caller changes.
 */
import { t } from "@/i18n";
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

export function storefrontRequest<T>(url: string, init?: RequestInit): Promise<T> {
  return onceInFlight(url, init, () => sendStorefront<T>(url, init));
}

async function sendStorefront<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    // JSON content type applies to string bodies only — a FormData body (the
    // prescription upload) must keep its browser-set multipart boundary.
    response = await fetch(url, {
      credentials: "same-origin",
      ...init,
      headers: {
        ...(typeof init?.body === "string" ? { "content-type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new StorefrontApiError(0, "UNKNOWN", t("storefront.request.offline"));
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error =
      payload && typeof payload === "object" && "error" in payload
        ? (payload as { error?: { code?: string; message?: string } & Record<string, unknown> })
            .error
        : undefined;
    const { code, message, requestId: _requestId, ...details } = error ?? {};
    throw new StorefrontApiError(
      response.status,
      (code as ApiErrorCode) ?? "UNKNOWN",
      message ?? t("storefront.request.failed"),
      details
    );
  }
  return payload as T;
}
