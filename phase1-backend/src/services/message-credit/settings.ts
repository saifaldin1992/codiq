/**
 * ق-516 — the numbers of the message credit that the owner writes himself: what 500 codes cost, how
 * many a message by SMS takes, how many the free month brings and the finished first path gives
 * (ق-540), and what each message costs Codiq.
 * One row of `platform_settings`; what is not written there is the number ق-391 and ق-475 set.
 *
 * A new number holds from the next sale and the next message. What was sold keeps its price.
 */
import { z } from "zod";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { prisma } from "../../db/prisma.js";
import type { DbClient } from "../entitlement/plans.js";
import { recordPlatformAuditEvent } from "../platform-audit.service.js";

const KEY = "message_credit";
export const PACK = 500;

const whole = (max: number, message: string) =>
  z.number(message).int(message).min(1, message).max(max, message);
const codesOrNone = (of: string) =>
  z
    .number(`${of} رقم صحيح.`)
    .int(`${of} رقم صحيح.`)
    .min(0, `${of} لا تقلّ عن صفر.`)
    .max(1_000_000, `${of} أكبر من المعقول.`);
const cost = z
  .number("كلفة الرسالة رقم أكبر من صفر.")
  .positive("كلفة الرسالة رقم أكبر من صفر.")
  .max(100_000, "كلفة الرسالة أكبر من المعقول.")
  .nullable();

export const creditSettingsSchema = z.object({
  packPriceIqd: whole(10_000_000, "سعر 500 رمز رقم صحيح أكبر من صفر."),
  smsUnits: whole(100, "رموز الرسالة العادية رقم صحيح بين 1 و100."),
  trialCodes: codesOrNone("رموز شهر التجربة"),
  startGiftCodes: codesOrNone("رموز هدية البداية"),
  /** Null until the message company says its price. */
  whatsappCostIqd: cost,
  smsCostIqd: cost,
});
type CreditSettings = z.infer<typeof creditSettingsSchema>;

const DEFAULTS: CreditSettings = {
  packPriceIqd: 15_000,
  smsUnits: 6,
  trialCodes: 100,
  startGiftCodes: 50,
  whatsappCostIqd: null,
  smsCostIqd: null,
};

export async function creditSettings(client: DbClient = prisma): Promise<CreditSettings> {
  const row = await client.platformSetting.findUnique({
    where: { key: KEY },
    select: { value: true },
  });
  if (!row) return DEFAULTS;
  return creditSettingsSchema.parse({ ...DEFAULTS, ...JSON.parse(row.value) });
}

export async function writeCreditSettings(actor: PlatformActor, after: CreditSettings) {
  return prisma.$transaction(async (tx) => {
    const before = await creditSettings(tx);
    const written = JSON.stringify(after);
    await tx.platformSetting.upsert({
      where: { key: KEY },
      create: { key: KEY, value: written },
      update: { value: written },
    });
    await recordPlatformAuditEvent(tx, {
      entityType: "setting",
      entityId: null,
      entityLabel: "رصيد رسائل التجار",
      action: "setting_changed",
      actor,
      metadata: { key: KEY, before, after },
    });
    return after;
  });
}
