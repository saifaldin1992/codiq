/** ق-433 — a merchant's own setting: written, taken back, and told in his stores' activity logs. */
import { prisma } from "../db/prisma.js";
import type { SettingValue } from "./config-settings.js";
import { recordAuditEvent } from "./soft-delete/audit-log.service.js";

export interface StoreActorRef {
  kind: "merchant" | "staff";
  id: string;
}

/**
 * Writes the merchant's word, or takes it back (null). It holds for every store he has, so a change
 * is a line in each one's activity log (ق-433): what it was, what it became, and who.
 */
export async function writeMerchantSetting(
  merchantId: string,
  actor: StoreActorRef,
  { code, label }: { code: string; label: string },
  value: SettingValue | null
) {
  await prisma.$transaction(async (tx) => {
    // One change of a merchant's settings at a time: «what it was» is what this one replaces.
    await tx.$queryRaw`SELECT id FROM merchants WHERE id = ${merchantId}::uuid FOR NO KEY UPDATE`;
    const where = { merchantId_code: { merchantId, code } };
    const before = (await tx.merchantSetting.findUnique({ where }))?.value ?? null;
    if (before === value) return;
    const by = { updatedByKind: actor.kind, updatedById: actor.id };
    if (value === null) await tx.merchantSetting.delete({ where });
    else
      await tx.merchantSetting.upsert({
        where,
        create: { merchantId, code, value, ...by },
        update: { value, ...by },
      });
    const stores = await tx.store.findMany({ where: { merchantId }, select: { id: true } });
    for (const store of stores)
      await recordAuditEvent(tx, {
        storeId: store.id,
        entityType: "merchant_setting",
        entityId: merchantId,
        entityLabel: label,
        action: "setting.changed",
        actor,
        metadata: { setting: code, before, after: value },
      });
  });
}
