/**
 * ق-516 — the owner adds 500 or 1,000 codes to a merchant once his money has come. The price is the
 * one written when it is sold; the line keeps it, and the platform's log says who added it.
 */
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { prisma } from "../../db/prisma.js";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "../list-page.js";
import { platformActorLabelFor, recordPlatformAuditEvent } from "../platform-audit.service.js";
import { balanceOf, creditInTurn } from "./balance.js";
import { creditSettings, PACK } from "./settings.js";

const RECENT = "message_credit_topups";
const nameOf = (merchant: { businessName: string | null; email: string }) =>
  merchant.businessName || merchant.email;

export async function addCredit(
  actor: PlatformActor,
  sale: { merchantId: string; units: number; priceIqd: number; requestId: string }
) {
  const { merchantId, units, requestId } = sale;
  const merchant = await prisma.merchant.findUnique({
    where: { id: merchantId },
    select: { businessName: true, email: true },
  });
  if (!merchant) throw new HttpError(404, "RESOURCE_NOT_FOUND", "التاجر غير موجود.");
  return prisma.$transaction(async (tx) => {
    await creditInTurn(tx, merchantId);
    const amountIqd = ((await creditSettings(tx)).packPriceIqd * units) / PACK;
    // One press of the button: a repeat finds the first.
    const repeated = await tx.messageCreditEntry.findUnique({
      where: { merchantId_requestId: { merchantId, requestId } },
      select: { id: true },
    });
    if (!repeated) {
      // The price he took the money at is the one on his screen, or he is asked again.
      if (amountIqd !== sale.priceIqd)
        throw new HttpError(409, "PRICE_CHANGED", "تغيّر سعر الرموز. راجع السعر ثم أضف الرصيد.", {
          priceIqd: amountIqd,
        });
      await tx.messageCreditEntry.create({
        data: {
          ...{ merchantId, kind: "topup", extraDelta: units, amountIqd, requestId },
          recordedByLabel: await platformActorLabelFor(tx, actor),
        },
      });
      await recordPlatformAuditEvent(tx, {
        entityType: "merchant",
        entityId: merchantId,
        entityLabel: nameOf(merchant),
        action: "message_credit_added",
        actor,
        metadata: { units, amountIqd },
      });
    }
    return { balance: await balanceOf(tx, merchantId) };
  });
}

/** What was sold to every merchant, newest first. */
export async function recentTopups(query: { cursor?: string; limit?: unknown }) {
  const limit = parseListLimit(query.limit);
  const cursor = await readListCursor(RECENT, query.cursor);
  const rows = await dbForPlatformDesk().messageCreditEntry.findMany({
    where: { kind: "topup", ...keysetWhere("createdAt", "desc", cursor) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: {
      ...{ id: true, extraDelta: true, amountIqd: true, recordedByLabel: true, createdAt: true },
      merchant: { select: { businessName: true, email: true } },
    },
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(RECENT, last.createdAt, last.id)
  );
  const topups = page.map(({ merchant, extraDelta: units, ...row }) => ({
    ...{ ...row, units, merchantName: nameOf(merchant) },
  }));
  return { topups, nextCursor };
}
