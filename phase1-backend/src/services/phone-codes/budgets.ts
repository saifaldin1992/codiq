/**
 * ق-555 — how many codes may go: to one number, and from the order's door of one store. Each
 * purpose has its own count, so what is asked at one door is not taken from another.
 *
 * The door's own two (`orderWalls`) count the codes nobody read back: a code that is read gives its
 * place back, so a busy store does not meet them.
 */
import {
  consumeStorefrontRateLimit,
  refundStorefrontRateLimit,
  storefrontAttempts,
} from "../storefront/rate-limit.js";

const HOUR_MS = 60 * 60 * 1000;
export const PER_HOUR = 5;
const PER_DAY = 15;
const UNREAD_FROM_ADDRESS = 10;
const UNREAD_IN_STORE = 30;

type Budget = { scope: string; rawKey: string; limit: number; windowMs: number };
type Spender = { place: { storeId: string | null }; purpose: string; to: string; walls?: Budget[] };

const budgetsOf = ({ place, purpose, to, walls = [] }: Spender): Budget[] => {
  const his = `${purpose}:${to}`;
  const here = `${place.storeId ?? "market"}:${his}`;
  return [
    { scope: "phone_code", rawKey: here, limit: PER_HOUR, windowMs: HOUR_MS },
    { scope: "phone_code_day", rawKey: his, limit: PER_DAY, windowMs: 24 * HOUR_MS },
    ...walls,
  ];
};

/** One more code; refuses with RATE_LIMITED past any of its budgets. */
export async function spendOne(asked: Spender) {
  for (const budget of budgetsOf(asked)) await consumeStorefrontRateLimit(budget);
}

/** Was a code refused to him past a budget that is still closed? */
export async function overBudget(asked: Spender) {
  for (const budget of budgetsOf(asked))
    if ((await storefrontAttempts(budget)) > budget.limit) return true;
  return false;
}

/** What a store's order codes stay within, whatever numbers are typed. */
export const orderWalls = (storeId: string, address: string): Budget[] => [
  {
    ...{ scope: "phone_code_address", rawKey: `${storeId}:${address}` },
    ...{ limit: UNREAD_FROM_ADDRESS, windowMs: HOUR_MS },
  },
  {
    ...{ scope: "phone_code_store", rawKey: storeId },
    ...{ limit: UNREAD_IN_STORE, windowMs: HOUR_MS },
  },
];

/** These codes were read back: their places at the door are free again. */
export async function giveWallsBack(walls: Budget[], codes: number) {
  for (const wall of walls)
    for (let n = 0; n < codes; n += 1) await refundStorefrontRateLimit(wall);
}
