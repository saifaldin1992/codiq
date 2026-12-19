/**
 * The screens a browser sweep visits, read from the client's own registries so a new screen
 * joins the sweep without anyone listing it here.
 *   OWNER_PATHS       — every key of OWNER_SCREENS (client/src/pages/owner-screens.ts)
 *   MERCHANT_SECTIONS — every "/merchant/dashboard/…" key of the merchant registry, without
 *                       that prefix, so a suite can put it under one store
 *   MARKET_PATHS      — the market's routes under /market, with no ":id" (a page that needs
 *                       a row the suite does not make); ":slug" is left for the suite's store
 */
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const quoted = (text, prefix) =>
  [...new Set(text.match(/"\/[a-z/-]*"/g) ?? [])]
    .map((key) => key.slice(1, -1))
    .filter((key) => key.startsWith(prefix));

export const OWNER_PATHS = quoted(
  read("client/src/pages/owner-screens.ts"),
  "/platform/dashboard/"
);

export const MERCHANT_SECTIONS = quoted(
  read("client/src/dashboard/merchant-screens.tsx"),
  "/merchant/dashboard/"
).map((path) => path.slice("/merchant/dashboard/".length));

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
