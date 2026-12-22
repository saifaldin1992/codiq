/**
 * The market's one fetch helper: same-origin, JSON, and an Arabic error message (market-error.ts).
 */
import { marketErrorText } from "./market-error";
import { onceInFlight } from "@/lib/request-dedupe";

export class MarketApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null
  ) {
    super(message);
  }
}

/** The market never shows English: a dropped connection is «Failed to fetch» in Chrome. */
export const NETWORK_TEXT = "تعذّر الاتصال بالخادم، حاول مرة أخرى";

/** `fetch`, with a failed connection turned into the Arabic message (an abort passes through). */
export async function marketFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new MarketApiError(NETWORK_TEXT, 0, "NETWORK");
  }
}

export function marketGet<T>(url: string, init?: { signal?: AbortSignal }): Promise<T> {
  return onceInFlight(url, init, () => sendGet<T>(url, init));
}

async function sendGet<T>(url: string, init?: { signal?: AbortSignal }): Promise<T> {
  const response = await marketFetch(url, {
    credentials: "same-origin",
    signal: init?.signal,
    headers: { accept: "application/json" },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new MarketApiError(
      body ? marketErrorText(body.error?.code, body.error?.message) : NETWORK_TEXT,
      response.status,
      body?.error?.code ?? null
    );
  }
  return body as T;
}

export type MarketGeography = {
  governorates: {
    key: string;
    name: string;
    /** Missing from an answer the browser kept from before ق-403. */
    nameKu?: string;
    districts: { id: number; name: string }[];
  }[];
};

let geographyRequest: Promise<MarketGeography> | null = null;
/**
 * One request per page load: the tree is the same for everyone and the server caches it for an
 * hour.
 */
export function loadMarketGeography(): Promise<MarketGeography> {
  geographyRequest ??= marketGet<MarketGeography>("/api/market/geo").catch((error) => {
    geographyRequest = null;
    throw error;
  });
  return geographyRequest;
}
