/**
 * ق-300 — the market's commission rate.
 *
 * A store's own order pays its plan's rate (zero since ق-300); an order the market brought
 * (`store_orders.via_market`) pays this one instead. One row in `platform_settings`, in basis
 * points, set by the owner alone and written to the platform audit log with the old value.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { recordPlatformAuditEvent } from "../platform-audit.service.js";

type DbClient = Prisma.TransactionClient | typeof prisma;

const MARKET_COMMISSION_KEY = "market.commission_bps";
/** What the migration seeds; also the answer if the row was ever removed. */
const DEFAULT_MARKET_COMMISSION_BPS = 300;
/** A ceiling no typo crosses: 30%. */
const MAX_MARKET_COMMISSION_BPS = 3000;

export async function marketCommissionBps(client: DbClient = prisma): Promise<number> {
  const row = await client.platformSetting.findUnique({
    where: { key: MARKET_COMMISSION_KEY },
    select: { value: true },
  });
  const parsed = row ? Number(row.value) : NaN;
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= MAX_MARKET_COMMISSION_BPS
    ? parsed
    : DEFAULT_MARKET_COMMISSION_BPS;
}

export async function setMarketCommissionBps(raw: unknown, actor: PlatformActor) {
  const bps = typeof raw === "number" ? raw : NaN;
  if (!Number.isInteger(bps) || bps < 0 || bps > MAX_MARKET_COMMISSION_BPS)
    throw new HttpError(
      422,
      "VALIDATION_FAILED",
      "عمولة السوق رقم صحيح بين 0 و3000 (كلّ 100 = 1٪، والأعلى 30٪)."
    );
  return prisma.$transaction(async (tx) => {
    const before = await marketCommissionBps(tx);
    await tx.platformSetting.upsert({
      where: { key: MARKET_COMMISSION_KEY },
      create: { key: MARKET_COMMISSION_KEY, value: String(bps) },
      update: { value: String(bps) },
    });
    await recordPlatformAuditEvent(tx, {
      entityType: "setting",
      entityId: null,
      entityLabel: "عمولة السوق",
      action: "setting_changed",
      actor,
      metadata: { key: MARKET_COMMISSION_KEY, before, after: bps },
    });
    return { commissionBps: bps };
  });
}
