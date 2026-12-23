/**
 * ق-419 — a merchant's own address opens his store and nothing else: no dashboard, no other store,
 * no market. Mounted twice, like the security headers: over the pages (server/index.ts), and over
 * the API (app.ts), where it is the rule itself. Both name what IS open; the rest is closed.
 */
import type { RequestHandler } from "express";
import { HttpError } from "../auth/auth.errors.js";
import { addressOf } from "../services/store-host.service.js";

const isWithin = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/** The built files, the platform's public pages, and a crawler's files. */
const OPEN_PAGE = /^\/(assets\/|legal\/|\.well-known\/|status$|[^/]+\.[a-z0-9]{1,11}$)/i;

export const storeAddressPages: RequestHandler = (request, response, next) => {
  if (isWithin(request.path, "/api")) return next();
  addressOf(request.headers.host)
    .then((address) => {
      if (address === "platform") return next();
      if (!address) {
        response.status(404).type("text/plain").send("هذا العنوان غير مربوط بمتجر.");
        return;
      }
      const home = `/store/${encodeURIComponent(address.slug)}`;
      if (request.path === "/sitemap.xml") {
        response.redirect(302, `${home}/sitemap.xml`);
        return;
      }
      if (isWithin(request.path, home) || OPEN_PAGE.test(request.path)) return next();
      response.redirect(302, home);
    })
    // The page itself holds no data; the API below asks again and refuses.
    .catch(() => next());
};

const OPEN_API = /^\/(health|ready|public\/.+|auth\/password\/reset\/(inspect|consume))$/;
const PLATFORM_DOORS = new Set(["/public/merchants/register", "/public/demo-login"]);

export const storeAddressApi: RequestHandler = (request, _response, next) => {
  addressOf(request.headers.host)
    .then((address) => {
      if (address === "platform") return next();
      const open = OPEN_API.test(request.path) && !PLATFORM_DOORS.has(request.path);
      const own = address && isWithin(request.path, `/store/${encodeURIComponent(address.slug)}`);
      if (open || own) return next();
      throw new HttpError(
        404,
        "PLATFORM_ADDRESS_ONLY",
        "هذا العنوان يفتح متجره فقط. افتح هذه الصفحة على عنوان المنصّة."
      );
    })
    .catch(next);
};
