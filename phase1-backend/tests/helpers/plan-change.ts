import type { PrismaClient } from "@prisma/client";

/**
 * ق-410: who changes a merchant's plan answers for the subscription the outcome was read for. A
 * suite that only needs the merchant on a plan reads it here and sends it with the change.
 */
export async function planChange<Body extends object>(
  prisma: PrismaClient,
  merchantId: string,
  body?: Body
) {
  const current = await prisma.merchantSubscription.findFirst({
    where: { merchantId, status: "active" },
    select: { id: true },
  });
  return { ...body, expectedSubscriptionId: current?.id ?? null };
}
