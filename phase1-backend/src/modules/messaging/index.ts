import { defineModule } from "../platform-module.js";
import { registerMessagingRoutes } from "./routes.js";

/**
 * Messaging slice ر-أ (ق-262): the store and its customer talk inside the platform, a rules
 * assistant answers first, and every store's messages are its own.
 */
export const messagingModule = defineModule({
  id: "messaging",
  domain: "orders",
  title: "الرسائل — المتجر وزبونه والمساعد",
  register: registerMessagingRoutes,
});
