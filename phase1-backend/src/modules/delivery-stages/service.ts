/**
 * Ideas study ع-1 (decision ق-287) — the delivery stages a store uses, chosen from one FIXED list
 * (modules/market-orders/reasons.ts). A stage the store hides is not offered on the order page
 * and cannot be set; the order statuses themselves — and so the money, stock and reports — are
 * untouched.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { DELIVERY_STAGES } from "../market-orders/reasons.js";

const CODES: readonly string[] = DELIVERY_STAGES.map((stage) => stage.code);

async function hiddenStages(storeId: string): Promise<string[]> {
  const db = await dbForStore(storeId);
  const store = await db.store.findUnique({
    where: { id: storeId },
    select: { hiddenDeliveryStages: true },
  });
  return store?.hiddenDeliveryStages ?? [];
}

/** Every stage of the fixed list, with whether this store uses it. */
export async function deliveryStageChoice(storeId: string) {
  const hidden = await hiddenStages(storeId);
  return {
    stages: DELIVERY_STAGES.map((stage) => ({ ...stage, enabled: !hidden.includes(stage.code) })),
  };
}

/**
 * The stages offered on an order: the ones the store uses, plus the order's own stage should the
 * store have hidden it since — so the page still names where the parcel is.
 */
export async function offeredDeliveryStages(storeId: string, current: string | null) {
  const hidden = await hiddenStages(storeId);
  return DELIVERY_STAGES.filter((stage) => !hidden.includes(stage.code) || stage.code === current);
}

/** Refuses a stage the store has hidden; clearing the stage (null) is always allowed. */
export async function assertDeliveryStageUsed(storeId: string, stage: string | null) {
  if (stage && (await hiddenStages(storeId)).includes(stage))
    throw new HttpError(
      409,
      "DELIVERY_STAGE_HIDDEN",
      "هذه المرحلة مخفيّة في إعدادات الشحن لمتجرك؛ أظهرها أوّلاً لاستعمالها."
    );
}

export async function setHiddenDeliveryStages(storeId: string, hidden: readonly string[]) {
  if (hidden.some((code) => !CODES.includes(code)))
    throw new HttpError(422, "VALIDATION_FAILED", "مرحلة توصيل غير معروفة.");
  const db = await dbForStoreWrite(storeId);
  await db.store.update({
    where: { id: storeId },
    data: { hiddenDeliveryStages: Array.from(new Set(hidden)) },
  });
  return deliveryStageChoice(storeId);
}
