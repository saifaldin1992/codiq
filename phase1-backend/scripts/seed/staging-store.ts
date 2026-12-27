/** ق-554 — opens one of the staging site's stores, whole or not at all. */
import type { Prisma } from "@prisma/client";
import { prisma } from "../../src/db/prisma.js";
import { subscribeMerchantToDefaultPlan } from "../../src/services/entitlement.service.js";
import { nextOrderNumber } from "../../src/services/order-number.js";
import { createStoreFoundation } from "../../src/services/store-bootstrap.service.js";
import { identityDueFrom } from "../../src/modules/store-identity/service.js";
import { seatCustomer } from "./customers.js";
import { daysAgo } from "./days.js";
import { placePastOrders, type PastOrder } from "./past-orders.js";
import { stockShelf } from "./shelf.js";
import { mailOf, type StagingStore } from "./staging-stores.js";

type Db = Prisma.TransactionClient;
const COUPON = { code: "WELCOME10", percentOff: 10 };

/** The merchant and his plan; answers the plan as his ledger lines will name it. */
async function openMerchant(db: Db, seed: StagingStore, passwordHash: string) {
  const merchant = await db.merchant.create({
    data: {
      email: mailOf(seed.slug),
      passwordHash,
      businessName: seed.name,
      ownerName: seed.ownerName,
      phone: seed.phone,
      phoneNormalized: seed.phone,
      approvalStatus: seed.pending ? "pending" : "approved",
      createdAt: daysAgo(seed.orders.length ? 60 : 1),
    },
    select: { id: true },
  });
  const merchantId = merchant.id;
  if (seed.plan === "free month") await subscribeMerchantToDefaultPlan(db, merchantId);
  else {
    const { id: planId } = await db.plan.findUniqueOrThrow({ where: { code: seed.plan } });
    const startedAt = daysAgo(60);
    await db.merchantSubscription.create({
      data: { merchantId, planId, status: "active", startedAt },
    });
  }
  const { plan } = await db.merchantSubscription.findFirstOrThrow({
    where: { merchantId, status: "active" },
    select: { plan: { select: { code: true, commissionBps: true } } },
  });
  return { merchantId, plan };
}

/** What the shopper and the market see of the store, and where it delivers. */
async function dressStore(db: Db, storeId: string, seed: StagingStore) {
  const { place } = seed;
  const now = new Date();
  await db.store.update({
    where: { id: storeId },
    data: {
      isActive: !seed.pending,
      headline: seed.headline,
      businessType: seed.businessType,
      supportPhone: seed.phone,
      supportWhatsapp: seed.phone,
      governorateKey: place.governorate,
      city: place.city,
      addressLine: place.addressLine,
      ...(place.at && { latitude: place.at[0], longitude: place.at[1], pickupEnabled: true }),
      marketStatus: seed.market,
      ...(seed.market !== "unlisted" && { marketStatusAt: now }),
      ...(seed.market === "listed" && { marketListedAt: now, identityDueAt: identityDueFrom(now) }),
      ...(seed.verified && { identityVerifiedAt: now, identityDocumentKind: "national_id" }),
    },
  });
  const off = { amountIqd: 0, isEnabled: false, isSuggested: false };
  await db.deliveryRate.updateMany({ where: { storeId }, data: off });
  for (const [governorate, amountIqd] of Object.entries(seed.rates))
    await db.deliveryRate.update({
      where: { storeId_governorate: { storeId, governorate } },
      data: { amountIqd, isEnabled: true },
    });
  if (seed.courier) await db.storeCourier.create({ data: { storeId, ...seed.courier } });
}

async function hire(db: Db, storeId: string, seed: StagingStore, passwordHash: string) {
  if (!seed.employee) return;
  const { id: staffId } = await db.staff.create({
    data: {
      email: mailOf(`${seed.slug}-staff`),
      passwordHash,
      displayName: seed.employee.name,
      isActive: true,
    },
    select: { id: true },
  });
  await db.storeStaffMembership.create({
    data: { staffId, storeId, roleCode: "store_staff", isActive: true },
  });
}

/** The store's past, told of its own customers, under its own numbers. */
async function pastOf(db: Db, storeId: string, seed: StagingStore, passwordHash: string) {
  const people: Awaited<ReturnType<typeof seatCustomer>>[] = [];
  for (const { guest, ...who } of seed.customers)
    people.push(await seatCustomer(db, storeId, who, guest ? null : passwordHash));
  const startsAt = daysAgo(45);
  const terms = { kind: "percent", percentOff: COUPON.percentOff, maxUsesPerCustomer: 1, startsAt };
  const { id: couponId } = await db.coupon.create({
    data: { storeId, code: COUPON.code, codeNormalized: COUPON.code, ...terms },
    select: { id: true },
  });
  const orders: PastOrder[] = [];
  for (const order of seed.orders) {
    const who = people[order.customer];
    orders.push({
      number: await nextOrderNumber(db, storeId),
      status: order.status,
      daysAgo: order.daysAgo,
      customerId: who.id,
      customerName: who.fullName,
      phone: who.phone,
      governorate: who.governorate,
      addressLine1: who.address,
      landmark: who.landmark,
      lines: order.lines.map(([sku, quantity]) => ({ sku, quantity })),
      coupon: order.coupon && { id: couponId, ...COUPON },
      paymentStatus: ["completed", "returned"].includes(order.status) ? "paid" : "unpaid",
      courierName: order.courier && seed.courier?.name,
    });
  }
  return orders;
}

/** Everything about one merchant in one transaction: a run cut in the middle leaves none of it. */
export function openStagingStore(seed: StagingStore, passwordHash: string): Promise<string> {
  const { name, slug } = seed;
  return prisma.$transaction(
    async (db) => {
      const { merchantId, plan } = await openMerchant(db, seed, passwordHash);
      const { id } = await createStoreFoundation(
        { merchantId, name, slug, defaultSubdomain: slug },
        db
      );
      await dressStore(db, id, seed);
      await hire(db, id, seed, passwordHash);
      const { bySku } = await stockShelf(db, id, seed.sections, seed.products);
      const orders = await pastOf(db, id, seed, passwordHash);
      const rates = new Map(Object.entries(seed.rates));
      await placePastOrders(db, { id, plan, bySku, rates }, orders);
      return id;
    },
    { maxWait: 10_000, timeout: 120_000 }
  );
}
