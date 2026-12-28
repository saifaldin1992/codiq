/**
 * الكاشير (ق-132) — a store's tills: paired under a short name, listed, and revoked.
 */
import crypto from "node:crypto";
import {
  SERIALIZABLE_ATTEMPTS,
  isRetryableTransactionError,
  sleepBeforeRetry,
} from "../db/serializable-retry.js";
import { HttpError } from "../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../db/tenant-router.js";

/**
 * Four characters that survive being read aloud over a shop's noise and typed
 * from a printed receipt. Same alphabet discipline as the recovery codes:
 * no I, L, O, U, 0, 1 — the ones people misread.
 */
const DEVICE_SHORT_ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
function newDeviceShort(): string {
  return Array.from(
    { length: 4 },
    () => DEVICE_SHORT_ALPHABET[crypto.randomInt(DEVICE_SHORT_ALPHABET.length)]
  ).join("");
}

export async function createPosDevice(storeId: string, input: { label: unknown }) {
  const label = typeof input.label === "string" ? input.label.trim() : "";
  if (label.length < 2 || label.length > 60) {
    throw new HttpError(
      422,
      "INVALID_DEVICE_LABEL",
      "اسم الجهاز يجب أن يتكون من حرفين إلى ستين حرفاً — مثل «كاشير ١»."
    );
  }
  // deviceShort is unique per store; on the astronomically rare collision the
  // constraint fires and one retry resolves it.
  const db = await dbForStoreWrite(storeId);
  for (let attempt = 0; ; attempt += 1) {
    try {
      const device = await db.posDevice.create({
        data: { storeId, label, deviceShort: newDeviceShort() },
        select: { id: true, label: true, deviceShort: true, createdAt: true },
      });
      return { device };
    } catch (error) {
      if (attempt < SERIALIZABLE_ATTEMPTS - 1 && isRetryableTransactionError(error)) {
        await sleepBeforeRetry(attempt);
        continue;
      }
      throw error;
    }
  }
}

export async function listPosDevices(storeId: string) {
  const db = await dbForStore(storeId);
  const devices = await db.posDevice.findMany({
    where: { storeId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      label: true,
      deviceShort: true,
      revokedAt: true,
      lastSeenAt: true,
      createdAt: true,
    },
  });
  return { devices };
}

/**
 * Revoked, never deleted. The till's past sales keep naming it, and «هذا
 * الجهاز أُلغي يوم كذا» stays a checkable fact. Idempotent: revoking twice
 * keeps the FIRST timestamp, because "when did this stop being trusted" is an
 * audit answer that must not move on a double-click.
 */
export async function revokePosDevice(storeId: string, deviceId: string) {
  const db = await dbForStoreWrite(storeId);
  const result = await db.posDevice.updateMany({
    where: { id: deviceId, storeId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (result.count === 0) {
    const exists = await db.posDevice.findFirst({
      where: { id: deviceId, storeId },
      select: { id: true },
    });
    if (!exists) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الجهاز غير موجود.");
  }
}
