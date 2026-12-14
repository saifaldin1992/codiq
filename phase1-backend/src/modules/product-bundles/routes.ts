/**
 * Ideas study م-4 — bundles. The merchant's list rides `catalog.products.view`; writing one is
 * `catalog.products.update`, like setting a product's price. The shopper's page is public, and
 * so is the saving his cart holds — read for the cart he is looking at, never priced from his
 * word: the lines and their prices come from the cart itself.
 */
import type { Express, Request } from "express";
import { HttpError } from "../../auth/auth.errors.js";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { dbForStore } from "../../db/tenant-router.js";
import {
  asyncRoute,
  cachePublicStorefront,
  guestCartToken,
  requireStorefrontCustomer,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { cartBundleDiscounts } from "../../services/bundles/cart-discounts.js";
import { currentCart } from "../../services/storefront.service.js";
import { bundleParamsSchema, bundleSchema } from "./schema.js";
import {
  createBundle,
  removeBundle,
  storeBundles,
  storefrontBundle,
  updateBundle,
} from "./service.js";
import { assertPlanSwitch } from "../../services/entitlement/switches.js";

/** The shopper's own cart: his account's when he is signed in, his cookie's when not. */
async function cartOf(request: Request, storeId: string) {
  let customerId: string | undefined;
  try {
    customerId = (await requireStorefrontCustomer(request)).customer.id;
  } catch (error) {
    if (!(error instanceof HttpError) || ![401, 403].includes(error.status)) throw error;
  }
  return currentCart(storeId, { customerId, guestToken: guestCartToken(request) });
}

function registerMerchantBundleRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/bundles",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.view");
      response.status(200).json({ storeSlug: store.slug, bundles: await storeBundles(store.id) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/bundles",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      await assertPlanSwitch(store.merchantId, "bundles");
      const input = parseOrThrow(bundleSchema, request.body ?? {});
      response.status(201).json({ bundle: await createBundle(store.id, input) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/bundles/:bundleId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      await assertPlanSwitch(store.merchantId, "bundles");
      const { bundleId } = parseOrThrow(bundleParamsSchema, request.params);
      const input = parseOrThrow(bundleSchema, request.body ?? {});
      response.status(200).json({ bundle: await updateBundle(store.id, bundleId, input) });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/bundles/:bundleId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const { bundleId } = parseOrThrow(bundleParamsSchema, request.params);
      await removeBundle(store.id, bundleId);
      response.status(204).end();
    })
  );
}

export function registerProductBundleRoutes(app: Express) {
  registerMerchantBundleRoutes(app);
  app.get(
    "/store/:storeSlug/bundles/:bundleId",
    asyncRoute(async (request, response) => {
      const store = await resolveStorefrontStore(request.params.storeSlug);
      const { bundleId } = parseOrThrow(bundleParamsSchema, request.params);
      cachePublicStorefront(response);
      const bundle = await storefrontBundle(store.id, bundleId);
      response.status(200).json({ storeSlug: store.slug, bundle });
    })
  );
  // The saving the cart holds now — the same function the checkout runs under its lock.
  app.get(
    "/store/:storeSlug/cart/bundles",
    asyncRoute(async (request, response) => {
      const store = await resolveStorefrontStore(request.params.storeSlug);
      const cart = await cartOf(request, store.id);
      const result = await cartBundleDiscounts(await dbForStore(store.id), store.id, cart.items);
      response.status(200).json({
        storeSlug: store.slug,
        bundles: result.applied,
        totalIqd: result.totalIqd,
        lines: Object.fromEntries(result.lineDiscounts),
      });
    })
  );
}
