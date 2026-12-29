/** A made-up store's customers, each with one saved address. */
import type { Prisma } from "@prisma/client";
import { daysAgo } from "./days.js";

export interface SeatedCustomer {
  fullName: string;
  phone: string;
  email?: string;
  governorate: string;
  city: string;
  address: string;
  landmark?: string;
}

/** `passwordHash` opens an account; null leaves a guest the store knows by phone. */
export async function seatCustomer(
  db: Prisma.TransactionClient,
  storeId: string,
  who: SeatedCustomer,
  passwordHash: string | null
) {
  const createdAt = daysAgo(44);
  const { id } = await db.customer.create({
    data: {
      storeId,
      fullName: who.fullName,
      email: who.email ?? null,
      phone: who.phone,
      phoneNormalized: who.phone,
      passwordHash,
      isGuest: passwordHash === null,
      isActive: true,
      createdAt,
    },
    select: { id: true },
  });
  await db.customerAddress.create({
    data: {
      storeId,
      customerId: id,
      recipientName: who.fullName,
      fullAddress: who.address,
      city: who.city,
      governorate: who.governorate,
      landmark: who.landmark ?? null,
      phoneContactNormalized: who.phone,
      isDefault: true,
      createdAt,
    },
  });
  return { id, ...who };
}
