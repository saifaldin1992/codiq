/** A JSON body when the text is JSON, the text itself otherwise, null when empty. */
function bodyOf(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * One browser against `base`: a cookie jar that absorbs Set-Cookie and sends what it holds.
 * `cookies`: what other scripts of the page wrote there before, by name.
 */
export function cookieBrowser(base, cookies = {}) {
  const jar = new Map(Object.entries(cookies));
  const absorb = (response) => {
    for (const line of response.headers.getSetCookie?.() ?? []) {
      const [pair, ...attrs] = line.split(";");
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq).trim();
      const gone = attrs.some((attr) => /^\s*(max-age=0|expires=thu, 01 jan 1970)/i.test(attr));
      if (gone) jar.delete(name);
      else jar.set(name, pair.slice(eq + 1));
    }
  };
  return {
    has: (name) => jar.has(name),
    cookie: (name) => jar.get(name),
    async request(path, { method = "GET", body, form, headers = {} } = {}) {
      const cookie = Array.from(jar, ([name, value]) => `${name}=${value}`).join("; ");
      const response = await fetch(`${base}${path}`, {
        method,
        headers: {
          origin: base,
          ...(body ? { "content-type": "application/json" } : {}),
          ...(cookie ? { cookie } : {}),
          ...headers,
        },
        body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
      });
      absorb(response);
      return { status: response.status, payload: bodyOf(await response.text()) };
    },
  };
}
