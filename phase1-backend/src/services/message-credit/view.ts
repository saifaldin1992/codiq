/** ق-516 — what each side reads of the credit: the merchant his own, the owner every merchant's. */
import { prisma } from "../../db/prisma.js";
import { listMerchantsWithPlans } from "../entitlement.service.js";
import { monthStartBaghdad } from "../entitlement/usage.js";
import { codeSender } from "../phone-codes/provider.js";
import { balanceOf, balancesOf, isLow } from "./balance.js";
import { creditSettings } from "./settings.js";

/** The first moment of Baghdad's next month: 32 days after this one began are always inside it. */
const renewsAt = (now: Date) =>
  monthStartBaghdad(new Date(monthStartBaghdad(now).valueOf() + 32 * 86_400_000));

export async function merchantCreditView(merchantId: string, now = new Date()) {
  const [balance, settings] = await Promise.all([
    balanceOf(prisma, merchantId, now),
    creditSettings(),
  ]);
  return {
    ...balance,
    low: isLow(balance),
    renewsAt: renewsAt(now),
    costs: { whatsapp: 1, sms: settings.smsUnits },
    /** False while no message company is tied: nothing is sent, so nothing is taken. */
    sending: codeSender() !== null,
  };
}

/** The line over his dashboard; null while he has enough, or while nothing is sent. */
export async function lowCreditNotice(merchantId: string, now = new Date()) {
  if (!codeSender()) return null;
  const balance = await balanceOf(prisma, merchantId, now);
  return isLow(balance) ? { left: balance.left } : null;
}

export async function merchantsCredit(query: { cursor?: string; limit?: unknown; q?: string }) {
  const { merchants, nextCursor } = await listMerchantsWithPlans(
    query.limit,
    query.cursor,
    query.q
  );
  const balances = await balancesOf(
    prisma,
    merchants.map((merchant) => merchant.id)
  );
  return {
    merchants: merchants.map((merchant) => ({
      ...{ id: merchant.id, name: merchant.businessName || merchant.email },
      ...{ planName: merchant.plan?.name ?? null, isTrial: merchant.isTrial },
      left: balances.get(merchant.id)?.left ?? 0,
    })),
    nextCursor,
  };
}
