/**
 * The page a path is answered with: the built shell, with its head written from the database for
 * the public storefront pages. Without this every store on the platform shared one title.
 */
import type { Request, Response } from "express";
import {
  applyPlatformShare,
  applySeoToShell,
  storefrontSeoFor,
} from "../phase1-backend/src/services/storefront-seo.service.js";
import { marketIsOpen } from "../phase1-backend/src/services/market-door.js";
import { requirePlatformMember } from "../phase1-backend/src/auth/platform-permissions.js";
import { dressShell } from "../phase1-backend/src/modules/platform-identity/index.js";

export const originOf = (req: Request) => req.protocol + "://" + (req.get("host") ?? "");

const MARKET_PAGE = /^\/market(\/|$)/i;

/** ق-545 — is the market hidden from this visitor: the platform's own team sees it. */
async function marketHiddenFrom(req: Request) {
  // Unread, the page is served as it is: a visitor's page is never lost to this question.
  if (await marketIsOpen().catch(() => true)) return false;
  if (!MARKET_PAGE.test(req.path)) return true;
  return requirePlatformMember(req).then(
    () => false,
    () => true
  );
}

/** `App.tsx` reads this mark, and has no market to open. */
const withoutMarket = (html: string) => html.replace("<html ", '<html data-market="hidden" ');

export async function sendPage(req: Request, res: Response, shell: () => Promise<string>) {
  const origin = originOf(req);
  const hidden = await marketHiddenFrom(req);
  // A page of the hidden market is a page that is not there.
  const gone = hidden && MARKET_PAGE.test(req.path);
  const seo = gone ? null : await storefrontSeoFor(req.path, origin);
  if (gone) res.status(404);
  // ق-286: the header says it before the page does; crawlers honour either.
  if (gone || (seo && !seo.indexable)) res.setHeader("x-robots-tag", "noindex");
  // Read per request rather than cached at boot: the shell changes on deploy, and a stale copy in
  // memory would outlive it.
  const html = await shell();
  const page = seo ? applySeoToShell(html, seo) : applyPlatformShare(html, origin);
  res.type("html").send(await dressShell(hidden ? withoutMarket(page) : page, seo !== null));
}
