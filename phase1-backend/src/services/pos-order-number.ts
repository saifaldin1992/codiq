/**
 * ق-521 — a counter sale's number is the one on the paper: POS-K7M2-1042, the device's own count.
 * A number already used (two computers on one device's name) keeps its paper readable and gets a
 * tail, so the two sales stay two. A till that sends none gets one from the clock.
 */
import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";

function tail(length: number) {
  const digit = () => crypto.randomInt(36).toString(36).toUpperCase();
  return Array.from({ length }, digit).join("");
}

export async function posOrderNumber(
  tx: Prisma.TransactionClient,
  storeId: string,
  device: { deviceShort: string },
  printed: number | undefined
): Promise<string> {
  const own = `POS-${device.deviceShort}`;
  if (printed === undefined) return `${own}-${Date.now().toString(36).toUpperCase()}${tail(2)}`;
  const orderNumber = `${own}-${printed}`;
  const taken = await tx.storeOrder.findFirst({
    where: { storeId, orderNumber },
    select: { id: true },
  });
  return taken ? `${orderNumber}-${tail(3)}` : orderNumber;
}
