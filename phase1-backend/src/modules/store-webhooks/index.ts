import { logger } from "../../logging/logger.js";
import { defineModule } from "../platform-module.js";
import { enqueueWebhookEvent } from "./dispatch.js";
import { registerWebhookRoutes } from "./routes.js";

async function quietly(work: Promise<unknown>) {
  try {
    await work;
  } catch (error) {
    logger.warn("webhook.enqueue_failed", { err: error });
  }
}

/** ق-331 (24-د): a store's webhooks — signed, retried for two days, logged for thirty. */
export const storeWebhooksModule = defineModule({
  id: "store-webhooks",
  domain: "identity",
  title: "روابط Webhooks للمتجر",
  register: registerWebhookRoutes,
  subscribe(bus) {
    bus.on(
      "order.created",
      "store-webhooks",
      ({ storeId, orderId, orderNumber, source, totalIqd }) =>
        quietly(
          enqueueWebhookEvent(storeId, "order.created", { orderId, orderNumber, source, totalIqd })
        )
    );
    bus.on(
      "order.pos_sale_recorded",
      "store-webhooks",
      ({ storeId, orderId, orderNumber, totalIqd }) =>
        quietly(
          enqueueWebhookEvent(storeId, "order.created", {
            orderId,
            orderNumber,
            source: "pos",
            totalIqd,
          })
        )
    );
    bus.on(
      "order.status_changed",
      "store-webhooks",
      ({ storeId, orderId, orderNumber, from, to }) =>
        quietly(
          enqueueWebhookEvent(storeId, "order.status_changed", { orderId, orderNumber, from, to })
        )
    );
    bus.on("customer.registered", "store-webhooks", ({ storeId, customerId }) =>
      quietly(enqueueWebhookEvent(storeId, "customer.registered", { customerId }))
    );
  },
});
