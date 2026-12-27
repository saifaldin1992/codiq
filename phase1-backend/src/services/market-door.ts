/**
 * ق-545 (ق-393) — the market is hidden until nine verified stores are in it, and opens by itself
 * then. Opened, it stays open: a store that leaves does not take a shopper's orders off the site.
 * «Verified» is the owner's word on who the merchant is (ق-289), not the shop's earned mark.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";

export const STORES_TO_OPEN = 9;
const OPENED_KEY = "market.opened_at";
const LOOK_AGAIN_MS = 10_000;
const VERIFIED_IN_MARKET: Prisma.StoreWhereInput = {
  marketStatus: "listed",
  isActive: true,
  status: { notIn: ["suspended", "closed"] },
  merchant: { isActive: true },
  identityVerifiedAt: { not: null },
};

let looked: { at: number; open: boolean } | null = null;

/** Has the ninth store been here: from then on it is open for good. */
export const marketWasOpened = async (): Promise<boolean> =>
  (await prisma.platformSetting.findUnique({ where: { key: OPENED_KEY } })) !== null;

async function openWith(verified: number): Promise<boolean> {
  // Tests and a staging server see the market without nine stores.
  if (process.env.CODIQ_MARKET_OPEN?.trim() === "true") return true;
  if (await marketWasOpened()) return true;
  if (verified < STORES_TO_OPEN) return false;
  await prisma.platformSetting.createMany({
    data: [{ key: OPENED_KEY, value: new Date().toISOString() }],
    skipDuplicates: true,
  });
  return true;
}

/** For the owner's dashboard: is it open, and how many of the nine are in. */
export async function marketDoor() {
  const verifiedStores = await prisma.store.count({ where: VERIFIED_IN_MARKET });
  return { open: await openWith(verifiedStores), verifiedStores, storesToOpen: STORES_TO_OPEN };
}

export async function marketIsOpen(): Promise<boolean> {
  if (looked && (looked.open || Date.now() - looked.at < LOOK_AGAIN_MS)) return looked.open;
  const { open } = await marketDoor();
  looked = { at: Date.now(), open };
  return open;
}
