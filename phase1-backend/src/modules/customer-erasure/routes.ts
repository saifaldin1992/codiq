/**
 * ق-420 — «حذف حسابي»: the owner of an account deletes it, in the market or in one store. His own
 * session and his password; an account that never had one (a guest, or one the partner app opened)
 * is deleted by its session.
 *
 *   shopper   POST /market/me/erase
 *   customer  POST /store/:storeSlug/account/erase
 *
 * ق-505 — «خصوصية الزبائن»: a shopper asks from the store's own page, and the merchant answers.
 * Deleting is the store's policy and cannot be undone, so it is `settings.manage`, as a block is.
 *
 *   anyone    POST /store/:storeSlug/privacy/erasure-requests
 *   merchant  GET  /merchant/stores/:storeSlug/privacy/erasure-requests
 *             POST /merchant/stores/:storeSlug/privacy/erasure-requests/:requestId/decline
 *             POST /merchant/stores/:storeSlug/customers/:customerId/erase
 */
import type { Express, Request } from "express";
import { HttpError } from "../../auth/auth.errors.js";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { config } from "../../config.js";
import { dbForStore } from "../../db/tenant-router.js";
import { orderLookup } from "../../http/order-lookup.js";
import {
  asyncRoute,
  customerCookieName,
  requireStorefrontCustomer,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
  storefrontCookiePath,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { proveOwnPassword } from "../../services/own-password.js";
import { clearShopperCookie, requireShopper } from "../market-account/shopper-auth.js";
import { eraseShopper, eraseStoreCustomer } from "./erase.js";
import { askToBeErased, declineErasure, erasureRequests } from "./requests.js";
import { eraseAccountSchema, erasedCustomerParams, erasureRequestParams } from "./schema.js";

async function confirmed(
  request: Request,
  kind: "shopper" | "customer",
  account: { id: string; passwordHash: string | null }
) {
  const { password } = parseOrThrow(eraseAccountSchema, request.body ?? {});
  if (account.passwordHash === null) return;
  if (!password)
    throw new HttpError(422, "PASSWORD_REQUIRED", "اكتب كلمة مرور حسابك لتأكيد الحذف.");
  await proveOwnPassword({ kind, id: account.id, passwordHash: account.passwordHash }, password);
}

export function registerCustomerErasureRoutes(app: Express) {
  app.post(
    "/market/me/erase",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      await confirmed(request, "shopper", shopper);
      await eraseShopper(shopper.id);
      clearShopperCookie(response);
      response.status(200).json({ erased: true });
    })
  );

  app.post(
    "/store/:storeSlug/account/erase",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, customer } = await requireStorefrontCustomer(request);
      const db = await dbForStore(store.id);
      const { passwordHash } = await db.customer.findUniqueOrThrow({
        where: { id: customer.id },
        select: { passwordHash: true },
      });
      await confirmed(request, "customer", { id: customer.id, passwordHash });
      await eraseStoreCustomer(store.id, customer.id);
      response.clearCookie(customerCookieName(store.slug), {
        httpOnly: true,
        sameSite: "lax",
        secure: config.cookieSecure,
        path: storefrontCookiePath(store.slug),
      });
      response.status(200).json({ erased: true });
    })
  );
}

export function registerStoreErasureRoutes(app: Express) {
  app.post(
    "/store/:storeSlug/privacy/erasure-requests",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await resolveStorefrontStore(request.params.storeSlug);
      await askToBeErased(store.id, await orderLookup(request));
      response.status(202).json({ received: true });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/privacy/erasure-requests",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      response.setHeader("cache-control", "no-store");
      const requests = await erasureRequests(store.id);
      response.status(200).json({ storeSlug: store.slug, requests });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/privacy/erasure-requests/:requestId/decline",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const { requestId } = parseOrThrow(erasureRequestParams, request.params);
      await declineErasure(store.id, requestId);
      response.status(200).json({ declined: true });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/customers/:customerId/erase",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "settings.manage");
      const { customerId } = parseOrThrow(erasedCustomerParams, request.params);
      if (!(await eraseStoreCustomer(store.id, customerId, { by: actor })))
        throw new HttpError(404, "RESOURCE_NOT_FOUND", "هذا الزبون غير موجود، أو حُذفت بياناته.");
      response.status(200).json({ erased: true });
    })
  );
}
