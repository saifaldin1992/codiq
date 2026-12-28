import { Prisma, type PrismaClient } from "@prisma/client";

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

/**
 * ق-511: a smaller plan leaves what it lacks open for seven days. A suite about the plan itself
 * goes on as a merchant who never had more.
 */
export const noDaysLeft = (prisma: PrismaClient, merchantId: string) =>
  prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { featuresStopping: Prisma.DbNull },
  });

/** ق-561: a merchant whose free month is long over pays the plan's own price from the first. */
export const pastTheOffer = (prisma: PrismaClient, merchantId: string) =>
  prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { startedAt: new Date(Date.now() - 60 * 86_400_000) },
  });

/** A store's merchant on the terms a plan sells today, for a suite that is not about the change. */
export async function putOnPlan(prisma: PrismaClient, storeId: string, code: string) {
  const store = { id: storeId };
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: store });
  const plan = await prisma.plan.findUniqueOrThrow({
    where: { code },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  await prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { planId: plan.id, planVersionId: plan.versions[0].id, endsAt: null },
  });
  return plan.versions[0].limits as Record<string, number>;
}
