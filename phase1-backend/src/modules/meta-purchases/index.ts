import { logger } from "../../logging/logger.js";
import { defineModule } from "../platform-module.js";
import { registerMetaPurchasesRoutes } from "./routes.js";
import { orderMoved } from "./tell.js";

/** ق-570: Meta is told of an order by the server, for the customers who agreed. */
export const metaPurchasesModule = defineModule({
  id: "meta-purchases",
  domain: "marketing",
  title: "المشتريات إلى Meta من كودك",
  register: registerMetaPurchasesRoutes,
  subscribe(bus) {
    bus.on("order.status_changed", "meta-purchases", async ({ storeId, orderId }) => {
      try {
        await orderMoved(storeId, orderId);
      } catch (error) {
        logger.warn("meta_purchase.move_missed", { err: error }); // the worker's turn finds it
      }
    });
  },
});
