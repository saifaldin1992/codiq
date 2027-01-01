/**
 * و-2 / و-3 (ق-366) — the platform's customers, for the OWNER alone.
 *
 * One row per phone that entered the platform: a storefront customer (through the internal
 * identity, ق-277) or a market shopper, joined on the phone — the key the owner asked for. The
 * internal number is the identity's id; a shopper who never bought from a store has none yet.
 * Every store's rows are read, so it goes through the router's cross-store client.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { prisma } from "../../db/prisma.js";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { FREEABLE } from "../customer-erasure/unclaimed.js";
import { reliabilityOf } from "../../services/orders/customer-reliability.js";
import { recordPlatformAuditEvent } from "../../services/platform-audit.service.js";
import { CSV_UTF8_BOM, csvGuardedLine, type RowWriter } from "../../services/csv.js";
import {
  cursorDate,
  decodeListCursor,
  encodeListCursor,
  pageOf,
} from "../../services/list-page.js";
import { remembered } from "../../services/short-memory.js";
import { toAsciiDigits } from "../../../../shared/text/digits.js";

const PAGE_SIZE = 50;
const EXPORT_CAP = 50_000;
const EXPORT_BATCH = 1_000;
const CURSOR_KIND = "platform-customers";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type DirectoryRow = {
  row_key: string;
  phone: string;
  identity_id: string | null;
  shopper_id: string | null;
  freeable: boolean;
  first_seen: Date;
  stores: number;
  orders: number;
  last_order_at: Date | null;
};
type After = { at: Date; key: string } | undefined;

/** An internal number matches exactly; anything else matches the phone's digits anywhere. */
function searchFilter(query: string | undefined) {
  const text = (query ?? "").trim();
  if (!text) return Prisma.sql`TRUE`;
  if (UUID.test(text)) return Prisma.sql`identity_id = ${text.toLowerCase()}::uuid`;
  const digits = toAsciiDigits(text).replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length < 3)
    throw new HttpError(
      422,
      "INVALID_CUSTOMER_SEARCH",
      "اكتب 3 أرقام على الأقلّ أو الرقم الداخليّ."
    );
  return Prisma.sql`phone LIKE ${`%${digits}%`}`;
}

/** One row per phone: a store customer's identity and a market shopper, joined on it. */
const PEOPLE = Prisma.sql`
  SELECT COALESCE(i.id, s.id) AS row_key, COALESCE(i.phone_normalized, s.phone_normalized) AS phone,
         i.id AS identity_id, s.id AS shopper_id,
         LEAST(i.created_at, s.created_at) AS first_seen
    FROM customer_identities i
    FULL JOIN (SELECT id, phone_normalized, created_at FROM shoppers WHERE erased_at IS NULL) s
           ON s.phone_normalized = i.phone_normalized`;

/** Newest first, the row's own id breaking ties: the keyset a cursor resumes from. */
async function directoryRows(filter: Prisma.Sql, limit: number, after: After) {
  const resume = after
    ? Prisma.sql`(first_seen, row_key) < (${after.at}::timestamptz, ${after.key}::uuid)`
    : Prisma.sql`TRUE`;
  return dbForPlatformDesk().$queryRaw<DirectoryRow[]>(Prisma.sql`
    WITH people AS (${PEOPLE}), found AS (
      SELECT * FROM people WHERE ${filter} AND ${resume}
       ORDER BY first_seen DESC, row_key DESC LIMIT ${limit}
    )
    SELECT f.*,
      EXISTS (SELECT 1 FROM shoppers s WHERE s.id = f.shopper_id AND ${FREEABLE}) AS freeable,
      (SELECT count(DISTINCT c.store_id) FROM customers c
        WHERE c.identity_id = f.identity_id)::int AS stores,
      (SELECT count(*) FROM customers c
         JOIN store_orders o ON o.customer_id = c.id AND o.store_id = c.store_id
        WHERE c.identity_id = f.identity_id)::int AS orders,
      (SELECT max(o.created_at) FROM customers c
         JOIN store_orders o ON o.customer_id = c.id AND o.store_id = c.store_id
        WHERE c.identity_id = f.identity_id) AS last_order_at
      FROM found f
     ORDER BY f.first_seen DESC, f.row_key DESC`);
}

const shaped = (row: DirectoryRow) => ({
  phone: row.phone,
  internalId: row.identity_id,
  marketAccount: row.shopper_id !== null,
  numberFreeable: row.freeable, // ق-518
  firstSeenAt: row.first_seen,
  stores: row.stores,
  orders: row.orders,
  lastOrderAt: row.last_order_at,
});

/** ق-548: how many in all, read from every row, is kept a minute. A search is counted anew. */
const countPeople = async (filter: Prisma.Sql) => {
  const [counted] = await dbForPlatformDesk().$queryRaw<{ total: number }[]>(Prisma.sql`
    WITH people AS (${PEOPLE}) SELECT count(*)::int AS total FROM people WHERE ${filter}`);
  return counted?.total ?? 0;
};
const countEveryone = remembered(60_000, (_all: "all") => countPeople(Prisma.sql`TRUE`));

export async function customerDirectory(query: string | undefined, rawCursor: unknown) {
  const filter = searchFilter(query);
  const cursor = decodeListCursor(CURSOR_KIND, rawCursor);
  const after = cursor ? { at: cursorDate(cursor), key: cursor.id } : undefined;
  const [rows, total] = await Promise.all([
    directoryRows(filter, PAGE_SIZE + 1, after),
    query?.trim() ? countPeople(filter) : countEveryone("all"),
  ]);
  const { page, nextCursor } = pageOf(rows, PAGE_SIZE, (last) =>
    encodeListCursor(CURSOR_KIND, last.first_seen, last.row_key)
  );
  return { total, customers: page.map(shaped), nextCursor };
}

/**
 * The whole directory (or a search of it) as CSV, a keyset batch at a time, up to the cap.
 * ق-546: written in the platform's record before the first row leaves, without what was searched.
 */
export async function exportCustomerDirectory(
  actor: PlatformActor,
  query: string | undefined,
  begin: () => void,
  write: RowWriter
) {
  const filter = searchFilter(query); // a bad search is a 422, before the file begins
  await prisma.$transaction((tx) =>
    recordPlatformAuditEvent(tx, {
      entityType: "shopper",
      entityId: null,
      entityLabel: "زبائن المنصّة",
      action: "customers_exported",
      actor,
      metadata: { searched: Boolean(query?.trim()) },
    })
  );
  begin();
  await write(CSV_UTF8_BOM);
  await write(
    csvGuardedLine([
      "الهاتف",
      "الرقم الداخلي",
      "حساب في السوق",
      "عدد المتاجر",
      "عدد الطلبات",
      "أول ظهور",
      "آخر طلب",
    ])
  );
  let after: After;
  for (let written = 0; written < EXPORT_CAP; written += EXPORT_BATCH) {
    const rows = await directoryRows(filter, EXPORT_BATCH, after);
    for (const row of rows.map(shaped))
      await write(
        csvGuardedLine([
          row.phone,
          row.internalId,
          row.marketAccount ? "نعم" : "لا",
          row.stores,
          row.orders,
          row.firstSeenAt.toISOString(),
          row.lastOrderAt?.toISOString() ?? "",
        ])
      );
    const last = rows.at(-1);
    if (rows.length < EXPORT_BATCH || !last) return;
    after = { at: last.first_seen, key: last.row_key };
  }
}

type StoreRow = {
  store_slug: string;
  store_name: string;
  full_name: string;
  is_guest: boolean;
  phone_verified: boolean;
  since: Date;
  orders: number;
  last_order_at: Date | null;
};
type LookupRow = { store_slug: string; store_name: string; source: string; at: Date };

/** One internal number: its phone, its record, where it bought, and who looked it up. */
export async function internalCustomerDetail(internalId: string) {
  const db = dbForPlatformDesk();
  const [identity] = await db.$queryRaw<{ id: string; phone: string; created_at: Date }[]>`
    SELECT id, phone_normalized AS phone, created_at
      FROM customer_identities WHERE id = ${internalId}::uuid`;
  if (!identity)
    throw new HttpError(404, "CUSTOMER_IDENTITY_NOT_FOUND", "لا زبون بهذا الرقم الداخليّ.");
  const [stores, shoppers, lookups, [counted], record] = await Promise.all([
    db.$queryRaw<StoreRow[]>`
      SELECT s.slug AS store_slug, s.name AS store_name, c.full_name, c.is_guest,
             c.phone_verified_at IS NOT NULL AS phone_verified, c.created_at AS since,
             count(o.id)::int AS orders, max(o.created_at) AS last_order_at
        FROM customers c
        JOIN stores s ON s.id = c.store_id
        LEFT JOIN store_orders o ON o.customer_id = c.id AND o.store_id = c.store_id
       WHERE c.identity_id = ${internalId}::uuid
       GROUP BY s.slug, s.name, c.id
       ORDER BY c.created_at`,
    db.$queryRaw<{ full_name: string | null; created_at: Date }[]>`
      SELECT full_name, created_at FROM shoppers WHERE phone_normalized = ${identity.phone}`,
    db.$queryRaw<LookupRow[]>`
      SELECT s.slug AS store_slug, s.name AS store_name, l.source, l.created_at AS at
        FROM customer_reliability_lookups l JOIN stores s ON s.id = l.store_id
       WHERE l.phone_normalized = ${identity.phone}
       ORDER BY l.created_at DESC LIMIT 20`,
    db.$queryRaw<{ total: number }[]>`
      SELECT count(*)::int AS total FROM customer_reliability_lookups
       WHERE phone_normalized = ${identity.phone}`,
    reliabilityOf(identity.phone),
  ]);
  const shopper = shoppers[0];
  return {
    internalId: identity.id,
    phone: identity.phone,
    firstSeenAt: identity.created_at,
    reliability: record,
    marketAccount: shopper ? { name: shopper.full_name, since: shopper.created_at } : null,
    stores: stores.map((row) => ({
      storeSlug: row.store_slug,
      storeName: row.store_name,
      name: row.full_name,
      guest: row.is_guest,
      phoneVerified: row.phone_verified,
      since: row.since,
      orders: row.orders,
      lastOrderAt: row.last_order_at,
    })),
    lookups: {
      total: counted?.total ?? 0,
      recent: lookups.map((row) => ({
        storeSlug: row.store_slug,
        storeName: row.store_name,
        source: row.source,
        at: row.at,
      })),
    },
  };
}
