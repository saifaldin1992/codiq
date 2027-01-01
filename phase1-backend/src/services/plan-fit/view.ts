/**
 * ق-559 — what a merchant is told: the day, what his plan has room for, what goes on that day, and
 * what is put away already. In a free month's own week the plan is the free one he lands on.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { FIT_KINDS, type FitCounts } from "../../../../shared/plans/fit.js";
import { currentTerms, type DbClient } from "../entitlement/plans.js";
import { DEFAULT_PLAN_CODE, TRIAL_PLAN_CODE } from "../entitlement/subscribe.js";
import { subscriptionTerms } from "../entitlement/terms.js";
import { choiceOf } from "./choice.js";
import { roomIn, type Room } from "./room.js";
import { whatStays, type Choice, type Stays } from "./stays.js";

const his = (merchantId: string) =>
  Prisma.sql`(SELECT id FROM stores WHERE merchant_id = ${merchantId}::uuid)`;

/** His stores, categories, products and seats, counted where `where` holds. */
async function counted(
  client: DbClient,
  merchantId: string,
  where: { [kind in "stores" | "categories" | "products" | "seats"]: Prisma.Sql }
) {
  const [row] = await client.$queryRaw<FitCounts[]>`
    SELECT (SELECT count(*) FROM stores WHERE merchant_id = ${merchantId}::uuid
               AND ${where.stores})::int AS stores,
           (SELECT count(*) FROM product_categories WHERE store_id IN ${his(merchantId)}
               AND deleted_at IS NULL AND ${where.categories})::int AS categories,
           (SELECT count(*) FROM products WHERE store_id IN ${his(merchantId)}
               AND deleted_at IS NULL AND ${where.products})::int AS products,
           (SELECT count(*) FROM (
              SELECT id, is_active, plan_hidden_at FROM store_staff_memberships
               WHERE store_id IN ${his(merchantId)} AND deleted_at IS NULL
               UNION ALL
              SELECT id, is_active, plan_hidden_at FROM merchant_memberships
               WHERE merchant_id = ${merchantId}::uuid AND deleted_at IS NULL) seat
             WHERE ${where.seats})::int AS seats`;
  return row!;
}

/** Counted over what is in view now: what `stays` leaves out of it. */
export function whatGoes(client: DbClient, merchantId: string, stays: Stays) {
  const [seen, seat] = [Prisma.sql`plan_hidden_at IS NULL`, Prisma.sql`is_active`];
  const outside = (ids: string[]) => Prisma.sql`id <> ALL(${ids}::uuid[])`;
  return counted(client, merchantId, {
    stores: Prisma.sql`${seen} AND ${outside(stays.stores)}`,
    categories: Prisma.sql`${seen} AND ${outside(stays.categories)}`,
    products: Prisma.sql`${seen} AND id NOT IN (${stays.products})`,
    seats: Prisma.sql`${seat} AND ${outside(stays.seats)}`,
  });
}

function putAwayAlready(client: DbClient, merchantId: string) {
  const away = Prisma.sql`plan_hidden_at IS NOT NULL`;
  return counted(client, merchantId, {
    ...{ stores: away, categories: away },
    ...{ products: away, seats: away },
  });
}

export const any = (counts: FitCounts) => FIT_KINDS.some((kind) => counts[kind] > 0);

interface Fitting {
  /** The day what goes is put away; null when nothing waits. */
  day: Date | null;
  planName: string;
  room: Room;
}

/** The plan he is measured by; null for an account that is on none. */
async function fittingOf(merchantId: string, now: Date): Promise<Fitting | null> {
  const held = await prisma.merchantSubscription.findFirst({
    where: { merchantId, status: "active" },
    select: { id: true, endsAt: true, fitsOn: true, plan: { select: { code: true, name: true } } },
  });
  if (!held) return null;
  if (held.plan.code === TRIAL_PLAN_CODE && held.endsAt) {
    const free = await prisma.plan.findUnique({ where: { code: DEFAULT_PLAN_CODE } });
    if (!free) return null;
    const room = await roomIn(prisma, (await currentTerms(prisma, free.id)).limits);
    return { day: held.endsAt, planName: free.name, room };
  }
  const terms = (await subscriptionTerms(prisma, held.id, now)).current.limits;
  return { day: held.fitsOn, planName: held.plan.name, room: await roomIn(prisma, terms) };
}

/** By id, and counted: what would stay of what he has if the day were today. */
export async function outcomeOf(merchantId: string, room: Room, chosen: Choice) {
  const stays = await whatStays(prisma, merchantId, room, chosen);
  const [products, goes] = await Promise.all([
    prisma.$queryRaw<{ id: string }[]>(stays.products),
    whatGoes(prisma, merchantId, stays),
  ]);
  return { stays: { ...stays, products: products.map((row) => row.id) }, goes };
}

export async function planFitView(merchantId: string, now = new Date()) {
  const [fitting, hidden, chosen] = await Promise.all([
    fittingOf(merchantId, now),
    putAwayAlready(prisma, merchantId),
    choiceOf(prisma, merchantId),
  ]);
  if (!fitting) return null;
  return { ...fitting, hidden, ...(await outcomeOf(merchantId, fitting.room, chosen)) };
}

/** For the mail before a free month ends; null when the free plan has room for all he has. */
export async function whatLeaves(merchantId: string, now: Date) {
  const view = await planFitView(merchantId, now);
  if (!view || !any(view.goes)) return null;
  const { planName, room, goes } = view;
  return { planName, room, goes };
}
