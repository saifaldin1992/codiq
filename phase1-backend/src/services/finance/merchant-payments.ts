/**
 * ق-409 — every payment between Codiq and a merchant: how much, how, when and who wrote it down.
 *
 * Two records hold them: `merchant_payments` for the settlement account, `subscription_payments`
 * for the plan. The list reads both, so the merchant and the owner see one history. A payment is
 * written once per press of the button (`requestId`), and a mistake is returned by a row the other
 * way — the first row stays as it was written.
 */
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { prisma } from "../../db/prisma.js";
import { UUID_PATTERN } from "../keyset-cursor.js";
import {
  cursorDate,
  encodeListCursor,
  pageOf,
  parseListLimit,
  readListCursor,
} from "../list-page.js";
import { platformActorLabelFor, recordPlatformAuditEvent } from "../platform-audit.service.js";
import { merchantBalanceIqd, type FinanceClient } from "./account.js";
import { ledgerClock } from "./ledger.js";
import type { AccountPaymentMethod } from "./payment-methods.js";

type PaymentDirection = "from_merchant" | "to_merchant";

/** The day the money moved: as given, never ahead of now; now when nothing was given. */
export function paymentDate(paidAt: string | undefined, now: Date): Date {
  const date = paidAt === undefined ? now : new Date(paidAt);
  if (Number.isNaN(date.valueOf()) || date > now)
    throw new HttpError(422, "INVALID_PAYMENT_DATE", "تاريخ الدفعة اليوم أو قبله.");
  return date;
}

async function knownMerchant(tx: FinanceClient, merchantId: string) {
  const merchant = UUID_PATTERN.test(merchantId)
    ? await tx.merchant.findUnique({
        where: { id: merchantId },
        select: { id: true, businessName: true, email: true },
      })
    : null;
  if (!merchant) throw new HttpError(404, "RESOURCE_NOT_FOUND", "التاجر غير موجود.");
  return merchant;
}

/** Who wrote it down: the owner or a staff member in his own column, and his name as text. */
async function recordedBy(tx: Prisma.TransactionClient, actor: PlatformActor) {
  return {
    ...(actor.kind === "platform_owner"
      ? { platformOwnerId: actor.id }
      : { recordedByStaffId: actor.id }),
    recordedByLabel: await platformActorLabelFor(tx, actor),
  };
}

const PAYMENT = {
  id: true,
  direction: true,
  amountIqd: true,
  method: true,
  paidAt: true,
  reference: true,
  note: true,
  createdAt: true,
} satisfies Prisma.MerchantPaymentSelect;
type PaymentRow = Prisma.MerchantPaymentGetPayload<{ select: typeof PAYMENT }>;
const paymentView = (row: PaymentRow) => ({ ...row, amountIqd: Number(row.amountIqd) });

export async function recordMerchantPayment(
  actor: PlatformActor,
  merchantId: string,
  input: {
    requestId: string;
    direction: PaymentDirection;
    amountIqd: number;
    method: AccountPaymentMethod;
    paidAt?: string;
    reference?: string;
    note?: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const merchant = await knownMerchant(tx, merchantId);
    // The settlement's gate: a payment and a settlement of one merchant follow each other, so the
    // opening balance a settlement writes is the one the payment left.
    await ledgerClock(tx, merchant.id, "settle");
    const repeated = await tx.merchantPayment.findUnique({
      where: { merchantId_requestId: { merchantId: merchant.id, requestId: input.requestId } },
      select: PAYMENT,
    });
    const payment =
      repeated ??
      (await tx.merchantPayment.create({
        data: {
          merchantId: merchant.id,
          direction: input.direction,
          amountIqd: input.amountIqd,
          method: input.method,
          paidAt: paymentDate(input.paidAt, new Date()),
          reference: input.reference?.trim() || null,
          note: input.note?.trim() || null,
          requestId: input.requestId,
          ...(await recordedBy(tx, actor)),
        },
        select: PAYMENT,
      }));
    if (!repeated)
      await recordPlatformAuditEvent(tx, {
        entityType: "merchant",
        entityId: merchant.id,
        entityLabel: merchant.businessName || merchant.email,
        action: "merchant_payment_recorded",
        actor,
        metadata: {
          paymentId: payment.id,
          direction: input.direction,
          amountIqd: input.amountIqd,
          method: input.method,
        },
      });
    return {
      payment: paymentView(payment),
      /** The settled account after it: what the next settlement opens with. */
      openingBalanceIqd: await merchantBalanceIqd(tx, merchant.id),
    };
  });
}

/** The same money the other way, naming the payment it corrects. Once per payment. */
export async function correctMerchantPayment(
  actor: PlatformActor,
  merchantId: string,
  paymentId: string,
  reason: string
) {
  return prisma.$transaction(async (tx) => {
    const merchant = await knownMerchant(tx, merchantId);
    await ledgerClock(tx, merchant.id, "settle");
    const original = UUID_PATTERN.test(paymentId)
      ? await tx.merchantPayment.findFirst({
          where: { id: paymentId, merchantId: merchant.id, correctsId: null },
          select: { ...PAYMENT, correctedBy: { select: { id: true } } },
        })
      : null;
    if (!original) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الدفعة غير موجودة.");
    if (original.correctedBy)
      throw new HttpError(409, "PAYMENT_ALREADY_CORRECTED", "هذه الدفعة مُصحَّحة من قبل.");
    await tx.merchantPayment.create({
      data: {
        merchantId: merchant.id,
        direction: original.direction === "to_merchant" ? "from_merchant" : "to_merchant",
        amountIqd: original.amountIqd,
        method: original.method,
        paidAt: original.paidAt,
        note: reason,
        requestId: randomUUID(),
        correctsId: original.id,
        ...(await recordedBy(tx, actor)),
      },
    });
    await recordPlatformAuditEvent(tx, {
      entityType: "merchant",
      entityId: merchant.id,
      entityLabel: merchant.businessName || merchant.email,
      action: "merchant_payment_corrected",
      actor,
      metadata: { paymentId: original.id, amountIqd: Number(original.amountIqd), reason },
    });
    return { openingBalanceIqd: await merchantBalanceIqd(tx, merchant.id) };
  });
}

const PAYMENTS_KIND = "finance.payments";

interface PaymentLine {
  id: string;
  kind: "account" | "subscription";
  direction: PaymentDirection;
  amountIqd: bigint;
  method: string;
  paidAt: Date;
  months: number | null;
  reference: string | null;
  note: string | null;
  recordedByLabel: string;
  correctedAt: Date | null;
  createdAt: Date;
}

/** Newest first, both kinds together. A corrected payment stays in the list and says so. */
export async function merchantPayments(
  merchantId: string,
  rawLimit?: unknown,
  rawCursor?: unknown
) {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(PAYMENTS_KIND, rawCursor);
  const after = cursor
    ? Prisma.sql`WHERE (p."createdAt", p.id) < (${cursorDate(cursor)}, ${cursor.id}::uuid)`
    : Prisma.empty;
  const rows = await prisma.$queryRaw<PaymentLine[]>`
    SELECT * FROM (
      SELECT a.id, 'account' AS kind, a.direction, a.amount_iqd AS "amountIqd", a.method,
             a.paid_at AS "paidAt", NULL::int AS months, a.reference, a.note,
             a.recorded_by_label AS "recordedByLabel", c.created_at AS "correctedAt",
             a.created_at AS "createdAt"
        FROM merchant_payments a LEFT JOIN merchant_payments c ON c.corrects_id = a.id
       WHERE a.merchant_id = ${merchantId}::uuid AND a.corrects_id IS NULL
      UNION ALL
      SELECT s.id, 'subscription', 'from_merchant', s.amount_iqd::bigint, s.method,
             s.paid_at, s.months, NULL, s.note, s.recorded_by_label, c.created_at, s.created_at
        FROM subscription_payments s
        LEFT JOIN subscription_payment_corrections c ON c.payment_id = s.id
       WHERE s.merchant_id = ${merchantId}::uuid
    ) p ${after}
    ORDER BY p."createdAt" DESC, p.id DESC LIMIT ${limit + 1}`;
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(PAYMENTS_KIND, last.createdAt, last.id)
  );
  return {
    payments: page.map((row) => ({ ...row, amountIqd: Number(row.amountIqd) })),
    nextCursor,
  };
}
