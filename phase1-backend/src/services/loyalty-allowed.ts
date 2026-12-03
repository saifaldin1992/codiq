/**
 * «loyalty.enabled» is an ALLOW setting: closed by the platform, or by the merchant for all their
 * stores, one store's switch cannot open it. The registry advertised this; the programme read the
 * store's switch alone, so closing it from above changed nothing at the till. Read here directly
 * (not through config.service, which needs an active plan) so a merchant between subscriptions
 * does not break checkout.
 */
import type { Prisma } from "@prisma/client";
import type { prisma } from "../db/prisma.js";

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function loyaltyAllowedAboveStore(
  client: DbClient,
  merchantId: string
): Promise<boolean> {
  const [platform, merchant] = await Promise.all([
    client.platformSetting.findUnique({
      where: { key: "config.loyalty.enabled" },
      select: { value: true },
    }),
    client.merchantSetting.findFirst({
      where: { merchantId, code: "loyalty.enabled" },
      select: { value: true },
    }),
  ]);
  return platformSaysNo(platform?.value) === false && merchant?.value !== false;
}

function platformSaysNo(stored: string | undefined): boolean {
  if (stored === undefined) return false;
  try {
    return JSON.parse(stored) === false;
  } catch {
    return false;
  }
}
