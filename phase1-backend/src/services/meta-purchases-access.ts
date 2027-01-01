/**
 * ق-570 — what telling Meta of a store's orders needs: the platform opened it for the store, its
 * plan has the pixels, and the merchant switched them on, with his pixel's number and his key.
 */
import { dbForStore } from "../db/tenant-router.js";
import { capabilityOffered } from "./availability.service.js";
import { storeFeatureStopped } from "./entitlement/switches.js";

/** `keySealed` is opened where it is sent (modules/meta-purchases/send.ts), and nowhere else. */
export type MetaAccess = { pixelId: string; keySealed: string; testCode: string | null };

/** Null while anything of it is missing. */
export async function metaPurchasesAccess(storeId: string): Promise<MetaAccess | null> {
  const row = await (
    await dbForStore(storeId)
  ).storeMarketingSettings.findUnique({
    where: { storeId },
    select: {
      isEnabled: true,
      metaPixelId: true,
      metaKeySealed: true,
      metaTestCode: true,
      store: { select: { merchantId: true } },
    },
  });
  if (!row?.isEnabled || !row.metaPixelId || !row.metaKeySealed) return null;
  if (await storeFeatureStopped(storeId, "social_pixels")) return null;
  const tenant = { merchantId: row.store.merchantId, storeId };
  if (!(await capabilityOffered("marketing.meta_purchases", tenant))) return null;
  return { pixelId: row.metaPixelId, keySealed: row.metaKeySealed, testCode: row.metaTestCode };
}
