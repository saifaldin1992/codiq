import { defineModule } from "../platform-module.js";
import { registerOrderContactRoutes } from "./routes.js";

/** ق-473: what came of asking the customer about an order before packing it. */
export const orderContactModule = defineModule({
  id: "order-contact",
  domain: "orders",
  title: "التأكيد مع الزبون",
  register: registerOrderContactRoutes,
});
