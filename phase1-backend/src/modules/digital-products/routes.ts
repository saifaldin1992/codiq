/**
 * Digital products — the merchant's settings and codes, the merchant's «the money is in» button,
 * and the buyer's view of what he received (storefront account and market).
 */
import type { Express } from "express";
import { HttpError } from "../../auth/auth.errors.js";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { dbForStore } from "../../db/tenant-router.js";
import {
  asyncRoute,
  requireStorefrontCustomer,
  requireTrustedWriteOrigin,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { requireShopper } from "../market-account/shopper-auth.js";
import { ownedOrder } from "../market-orders/after-sales.service.js";
import { deliverOwed, owedCount, receivedItems } from "../../services/digital-delivery.js";
import { digitalCodesSchema, digitalSettingsSchema } from "./schema.js";
import { addCodes, digitalSummary, removeCode, setDigital } from "./service.js";

const orderMissing = () => new HttpError(404, "ORDER_NOT_FOUND", "الطلب غير موجود.");
const isId = (value: string) => /^[0-9a-f-]{36}$/i.test(value);

function registerMerchantProductRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/catalog/products/:productId/digital",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const digital = await digitalSummary(store.id, request.params.productId);
      response.status(200).json({ storeSlug: store.slug, digital });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/catalog/products/:productId/digital",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const input = parseOrThrow(digitalSettingsSchema, request.body ?? {});
      const digital = await setDigital(store.id, request.params.productId, input);
      response.status(200).json({ digital });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/catalog/products/:productId/digital/codes",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const { codes } = parseOrThrow(digitalCodesSchema, request.body ?? {});
      response.status(201).json(await addCodes(store.id, request.params.productId, codes));
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/catalog/products/:productId/digital/codes/:codeId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      await removeCode(store.id, request.params.productId, request.params.codeId);
      response.status(204).end();
    })
  );
}

function registerMerchantOrderRoutes(app: Express) {
  // What this order handed over and still owes — the merchant's order page.
  app.get(
    "/merchant/stores/:storeSlug/orders/:orderId/digital",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "orders.view");
      const { orderId } = request.params;
      if (!isId(orderId)) throw orderMissing();
      const db = await dbForStore(store.id);
      const own = await db.storeOrder.findFirst({
        where: { id: orderId, storeId: store.id },
        select: { id: true },
      });
      if (!own) throw orderMissing();
      const [owed, items] = await Promise.all([
        owedCount(db, store.id, orderId),
        receivedItems(db, store.id, orderId),
      ]);
      response.status(200).json({ storeSlug: store.slug, owed, items });
    })
  );
  // The merchant received the money (cash on delivery, a transfer): hand over now.
  app.post(
    "/merchant/stores/:storeSlug/orders/:orderId/digital/deliver",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "orders.update");
      const { orderId } = request.params;
      if (!isId(orderId)) throw orderMissing();
      const db = await dbForStore(store.id);
      const delivered = await db.$transaction(async (tx) => {
        const order = await tx.storeOrder.findFirst({
          where: { id: orderId, storeId: store.id },
          select: { status: true },
        });
        if (!order) throw orderMissing();
        if (order.status === "cancelled" || order.status === "rejected")
          throw new HttpError(409, "ORDER_CLOSED", "الطلب ملغى؛ لا يُسلَّم شيء.");
        return deliverOwed(tx, store.id, orderId);
      });
      response.status(200).json({ delivered });
    })
  );
}

function registerBuyerRoutes(app: Express) {
  app.get(
    "/store/:storeSlug/account/orders/:orderId/digital",
    asyncRoute(async (request, response) => {
      const { store, customer } = await requireStorefrontCustomer(request);
      const { orderId } = request.params;
      if (!isId(orderId)) throw orderMissing();
      const db = await dbForStore(store.id);
      const own = await db.storeOrder.findFirst({
        where: { id: orderId, storeId: store.id, customerId: customer.id },
        select: { id: true },
      });
      if (!own) throw orderMissing();
      const items = await receivedItems(db, store.id, orderId);
      response.status(200).json({ storeSlug: store.slug, items });
    })
  );
  app.get(
    "/market/orders/:orderId/digital",
    asyncRoute(async (request, response) => {
      const { shopper } = await requireShopper(request);
      // The market page's own ownership check: the shopper's order, from whichever store.
      const own = await ownedOrder(shopper.id, request.params.orderId);
      const db = await dbForStore(own.storeId);
      response.status(200).json({ items: await receivedItems(db, own.storeId, own.id) });
    })
  );
}

export function registerDigitalProductRoutes(app: Express) {
  registerMerchantProductRoutes(app);
  registerMerchantOrderRoutes(app);
  registerBuyerRoutes(app);
}
