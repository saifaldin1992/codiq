/**
 * ق-357 — the JSON request seventy suites wrote for themselves, written once. The copies differed
 * in four small ways, and each is an option here so that a suite moving onto this helper keeps
 * exactly the requests it made before:
 *
 *   clear        run before every write (the suites that reset the storefront rate limits)
 *   origin       "never" · "writes" (non-GET only) · "always" — the trusted-origin header
 *   contentType  "body" (only when a body is sent) · "always"
 *   body         "truthy" (`body ? … : undefined`) · "defined" (`body === undefined ? …`)
 *   parse        "json" (204 → null, unparsable → null) · "text" (unparsable → the raw text)
 *
 * The answer is `{ status, payload, headers }`.
 */
export function jsonRequest(
  base,
  {
    clear,
    origin = "always",
    contentType = "body",
    body: sendBody = "defined",
    parse = "json",
  } = {}
) {
  return async function request(path, { method = "GET", body, token, headers = {} } = {}) {
    if (clear && method !== "GET") await clear();
    const sends = sendBody === "truthy" ? Boolean(body) : body !== undefined;
    const withOrigin = origin === "always" || (origin === "writes" && method !== "GET");
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(contentType === "always" || body ? { "content-type": "application/json" } : {}),
        ...(withOrigin ? { origin: base } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: sends ? JSON.stringify(body) : undefined,
    });
    let payload = null;
    if (parse === "json") {
      payload = response.status === 204 ? null : await response.json().catch(() => null);
    } else {
      const text = await response.text();
      try {
        payload = text ? JSON.parse(text) : null;
      } catch {
        payload = text;
      }
    }
    return { status: response.status, payload, headers: response.headers };
  };
}
