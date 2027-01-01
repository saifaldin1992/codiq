/**
 * ق-557 — the checkout transaction, run in its place: beside other stores' checkouts, or `alone`
 * after losing a race (checkout-queue.ts). The wait before a retry holds no place.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { inCheckoutPlace } from "./checkout-queue.js";

export const checkoutPlace = (alone: boolean) => ({
  transaction: <T>(
    sell: (tx: Prisma.TransactionClient) => Promise<T>,
    options: { isolationLevel: Prisma.TransactionIsolationLevel }
  ) => inCheckoutPlace(alone, () => prisma.$transaction(sell, options)),
});
