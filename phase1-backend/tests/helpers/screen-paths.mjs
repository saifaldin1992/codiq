/**
 * The screens a browser sweep visits, read from the client's own registries so a new screen
 * joins the sweep without anyone listing it here.
 *   OWNER_PATHS       — every key of OWNER_SCREENS (client/src/pages/owner-screens.ts), and
 *                       every page of the owner's menu
 *   MERCHANT_SECTIONS — every "/merchant/dashboard/…" key of the merchant registry and of his
 *                       menu, without that prefix, so a suite can put it under one store.
 *                       The menu is read too because the product and order screens are not in
 *                       the registry: the sweep missed all of them until ق-380. The till is
 *                       left out: its menu row opens a page outside the dashboard, and that
 *                       page has suites of its own (pos-offline, phase20a)
 *   MARKET_PATHS      — the market's routes under /market, with no ":id" (a page that needs
 *                       a row the suite does not make); ":slug" is left for the suite's store
 */
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const quoted = (text, prefix) =>
  [...new Set(text.match(/"\/[a-z/-]*"/g) ?? [])]
    .map((key) => key.slice(1, -1))
    .filter((key) => key.startsWith(prefix));

const MENU = ["merchant-nav.ts", "owner-nav.ts"]
  .map((file) => read(`client/src/config/${file}`))
  .join("\n");

/** Addresses kept for old links: each opens a page already in the sweep. */
const MOVED = quoted(
  read("client/src/config/owner-nav.ts").split("export const ownerMoved")[1],
  "/platform/dashboard/"
).filter((path) => !read("client/src/config/owner-nav.ts").includes(`path: "${path}"`));

export const OWNER_PATHS = quoted(
  read("client/src/pages/owner-screens.ts") + MENU,
  "/platform/dashboard/"
).filter((path) => !MOVED.includes(path));

export const MERCHANT_SECTIONS = quoted(
  read("client/src/dashboard/merchant-screens.tsx") + MENU,
  "/merchant/dashboard/"
)
  .map((path) => path.slice("/merchant/dashboard/".length))
  .filter((section) => section !== "till");

const MARKET_SOURCES = ["client/src/market/MarketApp.tsx"];
export const MARKET_PATHS = [
  ...new Set(
    MARKET_SOURCES.flatMap((file) =>
      [...read(file).matchAll(/path="([^"]*)"/g)].map((match) => match[1])
    )
  ),
]
  .filter((path) => !path.includes(":id") && !path.includes(":code") && !path.includes(":key"))
  .map((path) => `/market${path === "/" ? "" : path}`);
