/**
 * ق-525 — «استلام من المتجر»: who comes for the order, and the place a store shows him. The order
 * keeps his name and number and no address.
 */
import type { Prisma } from "@prisma/client";
import { normalizePhone } from "../../auth/identity.js";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { publicTerms, TERMS_SELECT } from "./order-terms.js";
import { requiredText } from "./shared.js";

type Contact = { recipientName?: unknown; phoneContact?: unknown };
type Buyer = { recipientName: string; phoneContactNormalized: string | null };

/** The name and number he typed for the store to call, or the buyer's own. */
export function whoCollects<Row extends Buyer>(buyer: Row, typed: unknown): Row {
  if (!typed || typeof typed !== "object") {
    if (buyer.phoneContactNormalized) return buyer;
    throw new HttpError(400, "INVALID_ADDRESS", "اكتب رقم هاتفك ليتّصل بك المتجر.");
  }
  const { recipientName, phoneContact } = typed as Contact;
  return {
    ...buyer,
    recipientName: requiredText(recipientName, "recipientName", 240),
    phoneContactNormalized: normalizePhone(phoneContact),
  };
}

/** What the store's public settings say of an order: its terms, and how it reaches him. */
export const DELIVERY_SELECT = {
  ...TERMS_SELECT,
  freeDeliveryFromIqd: true,
  pickupEnabled: true,
  latitude: true,
  longitude: true,
} as const;
export type DeliveryRow = Prisma.StoreGetPayload<{ select: typeof DELIVERY_SELECT }>;

export function publicDelivery(row: DeliveryRow) {
  const { freeDeliveryFromIqd, pickupEnabled, latitude, longitude } = row;
  return {
    ...publicTerms(row),
    ...(freeDeliveryFromIqd ? { freeDeliveryFromIqd } : {}),
    ...(pickupEnabled && latitude !== null && longitude !== null
      ? { pickup: { latitude, longitude } }
      : {}),
  };
}

const PLACE = { pickupEnabled: true, latitude: true, longitude: true, addressLine: true } as const;
type Place = Prisma.StoreGetPayload<{ select: typeof PLACE }>;
const asSettings = ({ pickupEnabled: enabled, ...place }: Place) => ({ enabled, ...place });

export async function pickupSettings(storeId: string) {
  const db = await dbForStore(storeId);
  const where = { id: storeId };
  return asSettings(await db.store.findUniqueOrThrow({ where, select: PLACE }));
}

export async function savePickup(
  storeId: string,
  { enabled, ...place }: ReturnType<typeof asSettings>
) {
  const db = await dbForStoreWrite(storeId);
  const data = { pickupEnabled: enabled, ...place };
  return asSettings(await db.store.update({ where: { id: storeId }, data, select: PLACE }));
}
