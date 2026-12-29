import { defineModule } from "../platform-module.js";
import { registerMerchantPushRoutes } from "./routes/merchant.js";
import { pushNewOrder } from "./new-order.js";
import { registerPushRoutes } from "./routes.js";
import { pushOrderStatus, pushStoreReply } from "./triggers.js";

/** ق-322, ق-566: push to a shopper's phone and a merchant's — off until the VAPID keys are set. */
export const pushNotificationsModule = defineModule({
  id: "push-notifications",
  domain: "platform",
  title: "إشعارات الهاتف",
  register(app) {
    registerPushRoutes(app);
    registerMerchantPushRoutes(app);
  },
  subscribe(bus) {
    bus.on("order.created", "push-notifications", (payload) => pushNewOrder(payload));
    bus.on("order.status_changed", "push-notifications", (payload) => pushOrderStatus(payload));
    bus.on("conversation.store_replied", "push-notifications", (payload) =>
      pushStoreReply(payload)
    );
  },
});
