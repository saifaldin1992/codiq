/**
 * Video tip #3 — identical reads in flight at the same moment go to the network once.
 *
 * Two panels that mount together and ask for the same URL used to send two requests for one
 * answer. A plain GET now shares the promise of the read already in flight for that URL, and only
 * while it is in flight: once it settles (answer or refusal) it is forgotten, so the next read
 * asks the server again. Nothing is cached, nothing goes stale.
 *
 * Never shared: a request with a method other than GET, with a body, or with its own abort
 * signal — one caller's abort must not cancel another caller's read. And a write forgets every
 * read in flight, when it is sent and again when it ends: a screen that saves and then reloads
 * must not be handed a read that started before the server had the change. The callers receive the
 * same parsed object; screens treat a reply as read-only (they copy into state), as they always
 * have.
 */
const inFlight = new Map<string, Promise<unknown>>();

function shareable(init?: RequestInit) {
  const method = (init?.method ?? "GET").toUpperCase();
  return method === "GET" && init?.body == null && !init?.signal;
}

export function onceInFlight<T>(
  url: string,
  init: RequestInit | undefined,
  send: () => Promise<T>
) {
  if (!shareable(init)) {
    if ((init?.method ?? "GET").toUpperCase() === "GET") return send();
    inFlight.clear();
    return send().finally(() => inFlight.clear());
  }
  const running = inFlight.get(url);
  if (running) return running as Promise<T>;
  const request: Promise<T> = send().finally(() => {
    // a write may have put a newer read in its place
    if (inFlight.get(url) === request) inFlight.delete(url);
  });
  inFlight.set(url, request);
  return request;
}
