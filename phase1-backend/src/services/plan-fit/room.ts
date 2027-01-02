/**
 * ق-559 — what a plan has room for, of the things a shopper or an employee sees: stores,
 * categories, products and seats. Orders and codes are counted by the month (usage.ts), and
 * pictures already stored stay stored.
 */
import { limitsFrom, type DbClient, type PlanFeatureCode } from "../entitlement/plans.js";
import { FIT_KINDS, type FitCounts, type FitKind } from "../../../../shared/plans/fit.js";
import { effectiveLimit } from "../entitlement/platform-cap.js";

export type Room = FitCounts;

const LIMIT_OF: Record<FitKind, PlanFeatureCode> = {
  stores: "max_stores",
  categories: "max_categories",
  products: "max_products",
  seats: "max_staff",
};

/** What the stored terms of a plan leave room for, under the platform's own ceilings. */
export async function roomIn(client: DbClient, terms: Record<string, number>): Promise<Room> {
  const limits = limitsFrom(terms);
  const [stores, categories, products, seats] = await Promise.all(
    FIT_KINDS.map((kind) => effectiveLimit(client, { limits }, LIMIT_OF[kind]))
  );
  return { stores: stores!, categories: categories!, products: products!, seats: seats! };
}
