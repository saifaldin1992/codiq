/**
 * ق-515 — the devices that typed a number's code in a store: the hash of the browser's own token
 * beside the number. It answers one question — «is this number confirmed on this device here?» —
 * and opens no account. The cookie that carries the token is http/phone-gate.ts's.
 */
import crypto from "node:crypto";
import { dbForStoreWrite } from "../../db/tenant-router.js";

const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

export async function knownDevice(storeId: string, phone: string, token: string | undefined) {
  if (!token) return false;
  const db = await dbForStoreWrite(storeId);
  const seen = await db.verifiedDevice.updateMany({
    where: { storeId, phoneNormalized: phone, deviceHash: hash(token) },
    data: { lastUsedAt: new Date() },
  });
  return seen.count > 0;
}

/** One device may hold several numbers, each of which typed its own code. */
export async function keepDevice(storeId: string, phone: string, token: string) {
  const row = { storeId, phoneNormalized: phone, deviceHash: hash(token) };
  const db = await dbForStoreWrite(storeId);
  await db.verifiedDevice.upsert({
    where: { storeId_phoneNormalized_deviceHash: row },
    create: row,
    update: { lastUsedAt: new Date() },
  });
}
