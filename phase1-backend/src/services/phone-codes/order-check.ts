/**
 * ق-515 — the question every order from a store's own pages meets: is his number confirmed here?
 *
 *   · nothing sends codes yet: no question, and the order carries no mark;
 *   · this device typed his number's code in this store: «confirmed»;
 *   · the code cannot reach him, or the merchant's credit is spent (ق-516): the order passes,
 *     marked «unconfirmed» — selling never stops;
 *   · otherwise the order waits for the code (428), and nothing of it was written.
 *
 * An order already placed under the same key is not asked again: a repeated press reads it back.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { priorSucceededCheckout } from "../storefront/checkout.js";
import { creditSpent } from "../message-credit/balance.js";
import { couldNotReach, onItsWay } from "./codes.js";
import { knownDevice } from "./devices.js";
import type { PhoneResult } from "./check-row.js";
import { codeSender } from "./provider.js";

type Asking = {
  store: { id: string };
  customer: { id: string; phoneNormalized: string | null };
  device: string | undefined;
  idempotencyKey: unknown;
};

export async function phoneCheckFor(asking: Asking): Promise<PhoneResult | undefined> {
  const { store, customer, device, idempotencyKey } = asking;
  const phone = customer.phoneNormalized;
  if (!codeSender() || !phone) return undefined;
  if (await knownDevice(store.id, phone, device)) return "confirmed";
  if (await priorSucceededCheckout(store.id, customer.id, idempotencyKey)) return undefined;
  const asked = { place: { storeId: store.id }, purpose: "order" as const, to: phone };
  if (await couldNotReach(asked)) return "unconfirmed";
  if ((await creditSpent(store.id)) && !(await onItsWay(asked))) return "unconfirmed";
  throw new HttpError(428, "PHONE_CODE_REQUIRED", "أكّد رقمك برمز يصلك، ثم يُرسل طلبك.");
}
