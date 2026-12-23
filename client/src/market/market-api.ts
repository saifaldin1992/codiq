/**
 * The market's one fetch helper: same-origin, JSON, and an Arabic error message (market-error.ts).
 */
import { marketErrorText } from "./market-error";
import { ConnectionError, exchange } from "@/lib/net";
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

/** The server's error object, when the answer carries one. */
export type Refused = { error?: { code?: string; message?: string } } | null;

export function marketGet<T>(url: string, init?: { signal?: AbortSignal }): Promise<T> {
  return onceInFlight(url, init, () => sendGet<T>(url, init));
}

async function sendGet<T>(url: string, init?: { signal?: AbortSignal }): Promise<T> {
  const { ok, status, payload } = await exchange<T>(url, {
    signal: init?.signal,
    headers: { accept: "application/json" },
  }).catch((error: unknown) => {
    if (!(error instanceof ConnectionError)) throw error; // an abort passes through
    throw new MarketApiError(error.message, 0, "NETWORK");
  });
  if (ok) return payload;
  const refusal = (payload as Refused)?.error;
  throw new MarketApiError(
    marketErrorText(refusal?.code, refusal?.message),
    status,
    refusal?.code ?? null
  );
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
