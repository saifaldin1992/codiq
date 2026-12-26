/**
 * ق-420 — deleting an account, in ONE transaction: his rows are locked, what is still open refuses
 * it, who he was goes, and what is owed after the commit (pictures in storage, the note kept
 * outside the database) is written beside it so that a storage outage cannot lose it.
 *
 * Two accounts, each deleted on its own: a market shopper — with the row every market store made
 * for him — and a customer of ONE store. The same number in another store is another account, and
 * it stays there.
 */
import { Prisma, type PrismaClient } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import type { StoreActor } from "../../auth/staff-permissions.js";
import { dbForMarket, dbForStoreWrite } from "../../db/tenant-router.js";
import { ERASED_NAME } from "../../services/erased-name.js";
import { recordAuditEvent } from "../../services/soft-delete/audit-log.service.js";
import type { ErasedKind } from "../../services/storage/erasure-notes.js";
import { forgetEmails, forgetPhones } from "./forget-contacts.js";
import { forgetConversations } from "../messaging/forget.js";
import { forgetCustomers } from "./forget-customers.js";
import { forgetShopper } from "./forget-shopper.js";
import { assertNothingOpen } from "./open-items.js";
import { settleErasure } from "./owed.js";

type Tx = Prisma.TransactionClient;
/** `again`: he was deleted once and an older copy of the database brought him back. */
type How = { again?: boolean };
/** ق-518: only while this still holds of the row `s`, and what is written beside it. */
type HowInMarket = How & { onlyIf?: Prisma.Sql; record?: (tx: Tx) => Promise<unknown> };
/** `by`: the store deletes its customer (ق-505); without it, he deletes himself. */
type HowInStore = How & { by?: StoreActor };
/** A customer of many years has many orders; the default five seconds is a small shop's. */
const LIMITS = { timeout: 30_000, maxWait: 10_000 };

/** The erasure and what it still owes; a row that is there already is owed again. */
async function owe(tx: Tx, subjectKind: ErasedKind, subjectId: string, objectKeys: string[]) {
  const { id } = await tx.customerErasure.upsert({
    where: { subjectKind_subjectId: { subjectKind, subjectId } },
    create: { subjectKind, subjectId, objectKeys },
    update: { objectKeys: { push: objectKeys }, completedAt: null },
    select: { id: true },
  });
  return id;
}

async function eraseIn(db: PrismaClient, work: (tx: Tx) => Promise<string | null>) {
  const erasure = await db.$transaction(work, LIMITS);
  if (erasure) await settleErasure(db, erasure);
  return erasure !== null;
}

/** False when there is nobody to delete: no such account, or already deleted. */
export async function eraseShopper(shopperId: string, how: HowInMarket = {}): Promise<boolean> {
  return eraseIn(dbForMarket(), async (tx) => {
    const [live] = await tx.$queryRaw<{ id: string }[]>`
      SELECT s.id FROM shoppers s
       WHERE s.id = ${shopperId}::uuid AND s.erased_at IS NULL AND ${how.onlyIf ?? Prisma.sql`TRUE`}
         FOR UPDATE OF s`;
    if (!live) return null;
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM customers WHERE shopper_id = ${shopperId}::uuid ORDER BY id FOR UPDATE`;
    const customers = rows.map((row) => row.id);
    if (!how.again) await assertNothingOpen(tx, customers, shopperId);
    const pictures = await forgetShopper(tx, shopperId, customers);
    await how.record?.(tx);
    return owe(tx, "shopper", shopperId, pictures);
  });
}

type Live = { phone: string | null; email: string | null; shopper: string | null };
const OF_THE_MARKET =
  "هذا الزبون اشترى منك عبر السوق، وحسابه هناك له وحده. يحذفه هو من صفحة «بياناتي» في السوق.";

/** Who deleted, and when; the customer is his number alone (ق-433). */
const logErased = (tx: Tx, storeId: string, customerId: string, actor: StoreActor) =>
  recordAuditEvent(tx, {
    storeId,
    entityType: "customer",
    entityId: customerId,
    entityLabel: ERASED_NAME,
    action: "customer.erased",
    actor,
  });

export async function eraseStoreCustomer(
  storeId: string,
  customerId: string,
  how: HowInStore = {}
): Promise<boolean> {
  return eraseIn(await dbForStoreWrite(storeId), async (tx) => {
    const [live] = await tx.$queryRaw<Live[]>`
      SELECT phone_normalized AS phone, email, shopper_id AS shopper FROM customers
       WHERE id = ${customerId}::uuid AND store_id = ${storeId}::uuid AND erased_at IS NULL
         FOR UPDATE`;
    if (!live) return null;
    if (how.by && live.shopper) throw new HttpError(409, "CUSTOMER_OF_THE_MARKET", OF_THE_MARKET);
    if (!how.again) await assertNothingOpen(tx, [customerId], null, Boolean(how.by));
    await forgetConversations(tx, [customerId], null);
    const pictures = await forgetCustomers(tx, [customerId]);
    if (live.phone) await forgetPhones(tx, [live.phone]);
    if (live.email) await forgetEmails(tx, [live.email]);
    if (how.by) await logErased(tx, storeId, customerId, how.by);
    return owe(tx, "customer", customerId, pictures);
  });
}
