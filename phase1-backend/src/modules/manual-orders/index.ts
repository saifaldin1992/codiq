import { defineModule } from "../platform-module.js";
import { registerManualOrderRoutes } from "./routes.js";

/** Ideas study ج-1: an order the merchant enters by hand, for a customer who rang or wrote. */
export const manualOrdersModule = defineModule({
  id: "manual-orders",
  domain: "orders",
  title: "الطلب اليدويّ",
  register: registerManualOrderRoutes,
});
