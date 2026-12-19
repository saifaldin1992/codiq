/**
 * ق-323 — a store's API keys: made by its owner, shown ONCE, kept only as a hash, revoked for
 * good. Ten live keys per store: one per integration is plenty, and a list he can read.
 */
import { randomBytes } from "node:crypto";
import { HttpError } from "../../auth/auth.errors.js";
import { API_KEY_PREFIX, hashApiKey } from "../../auth/api-key-actor.js";
import { KEY_PERMISSIONS } from "../../auth/staff-permissions.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";

const MAX_LIVE_KEYS = 10;

const VIEW = {
  id: true,
  name: true,
  prefix: true,
  lastUsedAt: true,
  revokedAt: true,
  createdAt: true,
} as const;

export async function listKeys(storeId: string) {
  const db = await dbForStore(storeId);
  const keys = await db.storeApiKey.findMany({
    where: { storeId },
    select: VIEW,
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return { keys, permissions: KEY_PERMISSIONS, maxLive: MAX_LIVE_KEYS };
}

export async function createKey(storeId: string, merchantId: string, name: string) {
  const db = await dbForStoreWrite(storeId);
  const live = await db.storeApiKey.count({ where: { storeId, revokedAt: null } });
  if (live >= MAX_LIVE_KEYS)
    throw new HttpError(
      409,
      "API_KEY_LIMIT",
      `لديك ${MAX_LIVE_KEYS} مفاتيح فعّالة — ألغِ واحداً لا تستعمله أوّلاً.`
    );
  const secret = `${API_KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
  const key = await db.storeApiKey.create({
    data: {
      storeId,
      name,
      prefix: secret.slice(0, 12),
      secretHash: hashApiKey(secret),
      createdBy: merchantId,
    },
    select: VIEW,
  });
  return { key, secret };
}

export async function revokeKey(storeId: string, keyId: string) {
  const db = await dbForStoreWrite(storeId);
  const done = await db.storeApiKey.updateMany({
    where: { id: keyId, storeId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (done.count === 0) throw new HttpError(404, "API_KEY_NOT_FOUND", "لا يوجد مفتاح فعّال بهذا.");
  return { revoked: true };
}
