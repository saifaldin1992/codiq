/**
 * ق-323 (ت-9) — a store's API key, as a guard.
 *
 * A key is `cdq_` and 43 characters of base64url (32 random bytes). It is looked up by its
 * SHA-256, for the store the path names, and acts as that store's OWNER — the audit trail reads
 * «the merchant», and `actor.apiKeyId` says which key — but only within KEY_PERMISSIONS:
 * catalogue, stock, orders, and reading customers. Team, settings, money, messages, the till and
 * the keys themselves stay with a person signed in. A route that asks for no permission at all
 * (the team room) is a person's place too, and refuses a key.
 */
import { createHash } from "node:crypto";
import type { Request } from "express";
import { dbForStore } from "../db/tenant-router.js";
import { assertFeatureRuns } from "../services/entitlement/switches.js";
import { consumeStorefrontRateLimit } from "../services/storefront/rate-limit.js";
import { HttpError } from "./auth.errors.js";
import { holdsPermissions } from "./permission-check.js";
import { KEY_PERMISSIONS } from "./staff-permissions.js";
import type { PermissionCode, StoreActorContext } from "./staff-permissions.js";
import { resolveStoreBySlug } from "./store-by-slug.js";

export const API_KEY_PREFIX = "cdq_";
const KEY_SHAPE = /^cdq_[A-Za-z0-9_-]{43}$/;

/** Requests a key may make per minute; a merchant's own integration, not a crawler. */
const KEY_BUDGET = { limit: 600, windowMs: 60_000 };
const TOUCH_EVERY_MS = 60_000;

/** The store's owner himself, signed in — not a key acting for him. For what only he sees. */
export const isOwnerInPerson = (actor: StoreActorContext["actor"]) =>
  actor.kind === "merchant" && !actor.apiKeyId;

export const isApiKeyToken = (token: string) => token.startsWith(API_KEY_PREFIX);
export const hashApiKey = (secret: string) => createHash("sha256").update(secret).digest("hex");

const refused = (status: number, code: string, message: string) =>
  new HttpError(status, code, message);

export async function resolveApiKeyActor(
  request: Request,
  token: string,
  permissions: readonly PermissionCode[],
  mode: "every" | "some"
): Promise<StoreActorContext> {
  if (!KEY_SHAPE.test(token)) throw refused(401, "API_KEY_INVALID", "مفتاح الربط غير صالح.");
  const store = await resolveStoreBySlug(request.params.storeSlug);
  const db = await dbForStore(store.id);
  const key = await db.storeApiKey.findUnique({
    where: { secretHash: hashApiKey(token) },
    select: { id: true, storeId: true, revokedAt: true, lastUsedAt: true },
  });
  if (!key) throw refused(401, "API_KEY_INVALID", "مفتاح الربط غير صالح.");
  if (key.storeId !== store.id)
    throw refused(403, "STORE_BOUNDARY_DENIED", "هذا المفتاح لمتجر آخر.");
  if (key.revokedAt) throw refused(401, "API_KEY_REVOKED", "أُلغي هذا المفتاح.");
  if (!store.merchant.isActive)
    throw refused(403, "MERCHANT_DISABLED", "حساب التاجر موقوف — تواصل مع إدارة المنصة.");
  await assertFeatureRuns(store.merchantId, "api_keys");
  const allowed = new Set<PermissionCode>(KEY_PERMISSIONS);
  if (!permissions.length || !holdsPermissions(allowed, permissions, mode)) {
    throw refused(403, "API_KEY_NOT_ALLOWED", "مفتاح الربط لا يفتح هذا الطلب.");
  }
  await consumeStorefrontRateLimit({ scope: "api_key", rawKey: key.id, ...KEY_BUDGET });
  if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > TOUCH_EVERY_MS)
    void db.storeApiKey
      .update({ where: { id: key.id }, data: { lastUsedAt: new Date() } })
      .catch(() => undefined);
  return {
    store,
    actor: { kind: "merchant", id: store.merchantId, apiKeyId: key.id },
    permissions: allowed,
  };
}
