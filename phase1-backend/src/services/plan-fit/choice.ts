/** ق-559 — what a merchant chose to keep, until the day it is used. */
import type { DbClient } from "../entitlement/plans.js";
import { NOTHING_CHOSEN, type Choice } from "./stays.js";

export async function choiceOf(client: DbClient, merchantId: string): Promise<Choice> {
  const row = await client.planChoice.findUnique({ where: { merchantId } });
  if (!row) return NOTHING_CHOSEN;
  const { storeIds, categoryIds, productIds, seatIds } = row;
  return { stores: storeIds, categories: categoryIds, products: productIds, seats: seatIds };
}

export async function keepChoice(client: DbClient, merchantId: string, choice: Choice) {
  const data = {
    storeIds: choice.stores,
    categoryIds: choice.categories,
    productIds: choice.products,
    seatIds: choice.seats,
  };
  await client.planChoice.upsert({
    where: { merchantId },
    create: { merchantId, ...data },
    update: data,
  });
}

/** Used, or no longer asked for. From then on what is in view says it. */
export const forgetChoice = (client: DbClient, merchantId: string) =>
  client.planChoice.deleteMany({ where: { merchantId } });
