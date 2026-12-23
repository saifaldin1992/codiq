/**
 * G-03, G-06 — the one door to our server. Every request ends: in an answer, or in an Arabic
 * sentence within its time — twenty seconds for a read, thirty for a write, five minutes for a
 * file on its way up. A browser's own words («Failed to fetch») never reach a screen.
 *
 * Screens call `lib/dashboard-api.ts` (the dashboards), `lib/storefront-request.ts` (a store) or
 * `market/market-api.ts`, which put their own error on top. `pnpm fetch:guard` keeps `fetch(`
 * inside `client/src/lib`.
 */
import { t } from "@/i18n";
import { counted, readAnswered, readUnanswered } from "./connection";

const READ_MS = 20_000;
const WRITE_MS = 30_000;
const UPLOAD_MS = 5 * 60_000;

/** `background`: nothing on the page waits for it, so its failure shows no bar. */
export type RequestOptions = RequestInit & { background?: boolean };

/** No answer came. The message is for the person. */
export class ConnectionError extends Error {
  constructor(
    message: string,
    readonly timedOut: boolean
  ) {
    super(message);
    this.name = "ConnectionError";
  }
}

const isRead = (init: RequestInit) => (init.method ?? "GET").toUpperCase() === "GET";

function timeFor(init: RequestInit) {
  if (init.body instanceof FormData || init.body instanceof Blob) return UPLOAD_MS;
  return isRead(init) ? READ_MS : WRITE_MS;
}

function wordsFor(init: RequestInit, timedOut: boolean) {
  if (!timedOut) return t("net.offline");
  return t(isRead(init) ? "net.slow" : "net.slowWrite");
}

const within = <T>(url: string, options: RequestOptions, read: (r: Response) => Promise<T>) =>
  counted(send(url, options, read));

/** Sends, then reads the answer with `read`, all inside the time the request has. */
async function send<T>(url: string, options: RequestOptions, read: (r: Response) => Promise<T>) {
  const { background, signal, ...init } = options;
  const gate = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    gate.abort();
  }, timeFor(init));
  const cancel = () => gate.abort(signal?.reason);
  if (signal?.aborted) cancel();
  else signal?.addEventListener("abort", cancel);
  try {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...init,
      signal: gate.signal,
    });
    const answer = await read(response);
    if (isRead(init)) readAnswered(url);
    return answer;
  } catch (error) {
    if (signal?.aborted) throw error; // the caller's own, not the connection's
    const words = wordsFor(init, timedOut);
    if (!isRead(init) || background) throw new ConnectionError(words, timedOut);
    readUnanswered(url, words); // the bar says why; the place it was for, only what is missing
    throw new ConnectionError(t("net.notArrived"), timedOut);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

/** What a request came back with; `payload` is null for an answer that is not JSON. */
type Answer<T> = { ok: boolean; status: number; payload: T };

export function exchange<T>(url: string, options: RequestOptions = {}): Promise<Answer<T>> {
  return within(url, options, async (response) => {
    const payload = await response.json().catch((error: unknown) => {
      if (error instanceof SyntaxError) return null; // no body, or a proxy's HTML page
      throw error; // the connection dropped, or time ran out, while it was arriving
    });
    return { ok: response.ok, status: response.status, payload: payload as T };
  });
}

/** A file's bytes, or null when the server refuses it. */
export function fetchFile(url: string, options: RequestOptions = {}): Promise<Blob | null> {
  return within(url, options, (response) =>
    response.ok ? response.blob() : response.arrayBuffer().then(() => null)
  );
}

/** What the page can do without: null when it is refused or does not arrive, and no bar. */
export const optional = <T>(url: string, options: RequestOptions = {}): Promise<T | null> =>
  exchange<T>(url, { ...options, background: true }).then(
    (answer) => (answer.ok ? answer.payload : null),
    () => null
  );
