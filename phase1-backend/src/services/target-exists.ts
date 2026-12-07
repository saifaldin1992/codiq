/**
 * A platform action aimed at a merchant or a store that does not exist is a
 * named 404 — not the foreign-key violation (a 500) the insert would raise.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { prisma } from "../db/prisma.js";

type Db = Prisma.TransactionClient | typeof prisma;

/** The id back, once it is known to name a merchant. */
export async function assertMerchantExists(db: Db, id: string): Promise<string> {
  if (await db.merchant.findUnique({ where: { id }, select: { id: true } })) return id;
  throw new HttpError(404, "MERCHANT_NOT_FOUND", "لا تاجر بهذا المعرّف.");
}

export async function assertStoreExists(db: Db, id: string): Promise<string> {
  if (await db.store.findUnique({ where: { id }, select: { id: true } })) return id;
  throw new HttpError(404, "STORE_NOT_FOUND", "لا متجر بهذا المعرّف.");
}
