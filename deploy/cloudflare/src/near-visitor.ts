/**
 * ق-430 — a picture is kept near the visitor: the second one to ask for it in the same place is
 * answered there, and the small server behind it is not asked again.
 *
 * WHAT IS KEPT. Only what the server itself says is the same for everybody and never changes at
 * its address: a whole `200` whose Cache-Control is `public` and `immutable` — product pictures,
 * banners, logos, the site's own hashed files. A page, an answer with a cookie, a private file, a
 * piece of a file: never. The key is the whole address, host included, because every store has a
 * host of its own.
 *
 * FOR HOW LONG. A day. The browser that already has the picture may keep it for a year; here a
 * merchant who takes a picture down must not have it handed to new visitors for long.
 */
const NEAR_SECONDS = 24 * 60 * 60;
/** What the server told the browser, carried beside the shorter life the copy here is given. */
const FOR_BROWSER = "x-codiq-browser-cache";
/** Of one request, not of the file. */
const OF_ONE_REQUEST = ["x-request-id", "server-timing", "date"];

type Store = {
  match: (request: Request) => Promise<Response | undefined>;
  put: (request: Request, response: Response) => Promise<unknown>;
};

const directives = (response: Response) =>
  (response.headers.get("cache-control") ?? "").split(",").map((part) => part.trim().toLowerCase());

function mayKeep(request: Request, response: Response) {
  if (response.status !== 200 || request.headers.has("range")) return false;
  if (response.headers.has("set-cookie")) return false;
  // The edge itself speaks every encoding to every visitor; nothing else may tell two apart.
  const vary = (response.headers.get("vary") ?? "").split(",").map((name) => name.trim());
  if (vary.some((name) => name && name.toLowerCase() !== "accept-encoding")) return false;
  const said = directives(response);
  return said.includes("public") && said.includes("immutable");
}

function copyToKeep(response: Response) {
  const kept = new Response(response.body, response);
  for (const name of OF_ONE_REQUEST) kept.headers.delete(name);
  kept.headers.set(FOR_BROWSER, response.headers.get("cache-control") ?? "");
  kept.headers.set("cache-control", `public, max-age=${NEAR_SECONDS}`);
  return kept;
}

function asTheServerSaid(kept: Response) {
  const answer = new Response(kept.body, kept);
  answer.headers.set("cache-control", kept.headers.get(FOR_BROWSER) ?? "no-store");
  answer.headers.delete(FOR_BROWSER);
  return answer;
}

/**
 * Answers `request` from `store` when it has it, else from `server` — and keeps that answer when
 * it may, after the visitor has been served (`later`). A store that fails is as if it were empty.
 */
export async function nearVisitor(
  request: Request,
  store: Store,
  server: () => Promise<Response>,
  later: (work: Promise<unknown>) => void
): Promise<Response> {
  if (request.method !== "GET") return server();
  const kept = await store.match(request).catch(() => undefined);
  if (kept) return asTheServerSaid(kept);
  const response = await server();
  if (mayKeep(request, response)) {
    const copy = copyToKeep(response.clone());
    later(store.put(request, copy).catch(() => undefined));
  }
  return response;
}
