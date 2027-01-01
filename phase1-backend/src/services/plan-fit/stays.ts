/**
 * ق-559 — what stays when a plan has room for less than a merchant has.
 *
 * What he chose stays, and nothing beside it. A kind he said nothing of is chosen for him: his
 * oldest store, its first categories as its menu lists them, then the first products in those as
 * the store lists them, and after them the products under no category. For the seats, the first
 * employee he added; one who works in a store that stays goes before one who does not.
 *
 * What is seen today goes before what is not, so a larger plan adds to what stayed and swaps none
 * of it, and a draft takes no place from a product on sale.
 */
import { Prisma } from "@prisma/client";
import type { DbClient } from "../entitlement/plans.js";
import { LIVE } from "../soft-delete/constants.js";
import { CATEGORY_ORDER } from "../store-categories.js";
import type { FitKind } from "../../../../shared/plans/fit.js";
import type { Room } from "./room.js";

/** What he chose, by id. */
export type Choice = Record<FitKind, string[]>;
export const NOTHING_CHOSEN: Choice = { stores: [], categories: [], products: [], seats: [] };

/** By id; products are too many to carry, so they are said as the query that finds them. */
export interface Stays {
  stores: string[];
  categories: string[];
  seats: string[];
  /** SQL: `(id)` of the products that stay. */
  products: Prisma.Sql;
}

/** The chosen ones that are still there; all of them where he chose none. */
const chosenOf = <Row extends { id: string }>(rows: Row[], chosen: string[]) => {
  const his = rows.filter((row) => chosen.includes(row.id));
  return his.length ? his : rows;
};
const idsOf = (rows: { id: string }[]) => rows.map((row) => row.id);

async function storesThatStay(
  client: DbClient,
  merchantId: string,
  room: number,
  chosen: string[]
) {
  const stores = await client.store.findMany({
    where: { merchantId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, status: true, planHiddenAt: true },
  });
  const later = (store: (typeof stores)[number]) =>
    (store.planHiddenAt ? 2 : 0) + (["suspended", "closed"].includes(store.status) ? 1 : 0);
  const ordered = [...stores].sort((a, b) => later(a) - later(b));
  return idsOf(chosenOf(ordered, chosen)).slice(0, room);
}

type Category = {
  id: string;
  storeId: string;
  parentCategoryId: string | null;
  hidden: boolean;
  planHiddenAt: Date | null;
  planHiddenWasHidden: boolean | null;
};

/** A store's menu from the top: each category with its branches under it. */
function menuOrder(categories: Category[], storeIds: string[]) {
  const under = new Map<string, Category[]>();
  for (const one of categories) {
    const key = one.parentCategoryId ?? one.storeId;
    under.set(key, [...(under.get(key) ?? []), one]);
  }
  const ordered: { id: string; later: number }[] = [];
  const walk = (key: string, above: number) => {
    for (const one of under.get(key) ?? []) {
      const byHim = one.planHiddenAt ? one.planHiddenWasHidden : one.hidden;
      const later = Math.max(above, byHim ? 2 : one.planHiddenAt ? 1 : 0);
      ordered.push({ id: one.id, later });
      walk(one.id, later);
    }
  };
  for (const storeId of storeIds) walk(storeId, 0);
  return ordered.sort((a, b) => a.later - b.later);
}

async function categoriesThatStay(
  client: DbClient,
  storeIds: string[],
  room: number,
  chosen: string[]
) {
  const categories = await client.productCategory.findMany({
    where: { storeId: { in: storeIds }, ...LIVE },
    orderBy: CATEGORY_ORDER,
    select: {
      ...{ id: true, storeId: true, parentCategoryId: true },
      ...{ hidden: true, planHiddenAt: true, planHiddenWasHidden: true },
    },
  });
  return idsOf(chosenOf(menuOrder(categories, storeIds), chosen)).slice(0, room);
}

/** A seat is one membership: in a store, or on the merchant's own team. */
async function seatsThatStay(
  client: DbClient,
  merchantId: string,
  storeIds: string[],
  room: number,
  chosen: string[]
) {
  const seats = await client.$queryRaw<{ id: string }[]>`
    SELECT id FROM (
      SELECT m.id, m.created_at, m.plan_hidden_at, m.store_id = ANY(${storeIds}::uuid[]) AS works
        FROM store_staff_memberships m JOIN stores st ON st.id = m.store_id
       WHERE st.merchant_id = ${merchantId}::uuid AND m.deleted_at IS NULL
         AND (m.is_active OR m.plan_hidden_at IS NOT NULL)
       UNION ALL
      SELECT id, created_at, plan_hidden_at, true FROM merchant_memberships
       WHERE merchant_id = ${merchantId}::uuid AND deleted_at IS NULL
         AND (is_active OR plan_hidden_at IS NOT NULL)) seat
     ORDER BY (plan_hidden_at IS NOT NULL), works DESC, created_at, id`;
  return idsOf(chosenOf(seats, chosen)).slice(0, room);
}

async function productsThatStay(
  client: DbClient,
  storeIds: string[],
  categoryIds: string[],
  room: number,
  chosen: string[]
) {
  const his = await client.product.count({
    where: { id: { in: chosen }, storeId: { in: storeIds }, ...LIVE },
  });
  const among = his
    ? Prisma.sql`p.id = ANY(${chosen}::uuid[])`
    : Prisma.sql`(p.category_id IS NULL OR p.category_id = ANY(${categoryIds}::uuid[]))`;
  return Prisma.sql`
    SELECT p.id FROM products p
     WHERE p.store_id = ANY(${storeIds}::uuid[]) AND p.deleted_at IS NULL AND ${among}
     ORDER BY (p.plan_hidden_at IS NOT NULL),
              NOT (p.is_active OR COALESCE(p.plan_hidden_was_active, false)),
              (p.category_id IS NULL), array_position(${storeIds}::uuid[], p.store_id),
              p.pin_position NULLS LAST, p.created_at DESC, p.id DESC
     LIMIT ${room}`;
}

export async function whatStays(
  client: DbClient,
  merchantId: string,
  room: Room,
  chosen: Choice
): Promise<Stays> {
  const stores = await storesThatStay(client, merchantId, room.stores, chosen.stores);
  const categories = await categoriesThatStay(client, stores, room.categories, chosen.categories);
  const seats = await seatsThatStay(client, merchantId, stores, room.seats, chosen.seats);
  const products = await productsThatStay(
    client,
    stores,
    categories,
    room.products,
    chosen.products
  );
  return { stores, categories, seats, products };
}
