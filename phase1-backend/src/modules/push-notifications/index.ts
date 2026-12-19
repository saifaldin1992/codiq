import { defineModule } from "../platform-module.js";
import { registerPushRoutes } from "./routes.js";
import { pushOrderStatus, pushStoreReply } from "./triggers.js";

/** ق-322: push notifications to the shopper's phone — off until the VAPID keys are set. */
export const pushNotificationsModule = defineModule({
  id: "push-notifications",
  domain: "platform",
  title: "إشعارات الهاتف",
  register: registerPushRoutes,
  subscribe(bus) {
    bus.on("order.status_changed", "push-notifications", (payload) => pushOrderStatus(payload));
    bus.on("conversation.store_replied", "push-notifications", (payload) =>
      pushStoreReply(payload)
    );
  },
});
