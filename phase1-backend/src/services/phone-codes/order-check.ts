/**
 * ق-515 — the question every order from a store's own pages meets: is his number confirmed here?
 *
 *   · nothing sends codes yet: no question, and the order carries no mark;
 *   · this device typed his number's code in this store: «confirmed»;
 *   · the code cannot reach him, no more codes may go now (ق-555), or the merchant's credit is
 *     spent (ق-516): the order passes, marked «unconfirmed» — selling never stops;
 *   · otherwise the order waits for the code (428), and nothing of it was written.
 *
 * An order already placed under the same key is not asked again: a repeated press reads it back.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { priorSucceededCheckout } from "../storefront/checkout.js";
import { creditSpent } from "../message-credit/balance.js";
import { orderWalls, overBudget } from "./budgets.js";
import { type Asked, couldNotReach, onItsWay, sendCode, type Signed } from "./codes.js";
import { knownDevice } from "./devices.js";
import type { PhoneResult } from "./check-row.js";
import { codeSender, type PhoneChannel } from "./provider.js";

type Asking = {
  store: { id: string };
  customer: { id: string; phoneNormalized: string | null };
  device: string | undefined;
  /** Where the press came from: the codes of one address are counted. */
  address: string;
  idempotencyKey: unknown;
};

/** An order's code in one store, asked for from one address. */
export const orderCode = (storeId: string, to: string, address: string) => ({
  ...{ place: { storeId }, purpose: "order" as const, to },
  walls: orderWalls(storeId, address),
});

/**
 * The step the page shows next: «code» — type it; «channel» — it could not be sent this way, try
 * the other; «none» — nothing to type, the order goes as it is.
 */
export async function sendOrderCode(asked: Signed, channel: PhoneChannel) {
  try {
    if (await sendCode(asked, channel)) return "code";
  } catch (error) {
    if (error instanceof HttpError && error.code === "RATE_LIMITED") return "none";
    throw error;
  }
  return channel === "whatsapp" ? "channel" : "none";
}

/** No code comes to him now, so his order does not wait for one. */
export const noCodeComes = async (asked: Asked) =>
  (await couldNotReach(asked)) || (await overBudget(asked));

export async function phoneCheckFor(asking: Asking): Promise<PhoneResult | undefined> {
  const { store, customer, device, address, idempotencyKey } = asking;
  const phone = customer.phoneNormalized;
  if (!codeSender() || !phone) return undefined;
  if (await knownDevice(store.id, phone, device)) return "confirmed";
  if (await priorSucceededCheckout(store.id, customer.id, idempotencyKey)) return undefined;
  const asked = orderCode(store.id, phone, address);
  if (await noCodeComes(asked)) return "unconfirmed";
  if ((await creditSpent(store.id)) && !(await onItsWay(asked))) return "unconfirmed";
  throw new HttpError(428, "PHONE_CODE_REQUIRED", "أكّد رقمك برمز يصلك، ثم يُرسل طلبك.");
}
