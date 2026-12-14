import { defineModule } from "../platform-module.js";
import { registerLandingOrderRoutes } from "./routes.js";

/** Ideas study م-1: a guest orders one product from the page an ad opened. */
export const landingOrdersModule = defineModule({
  id: "landing-orders",
  domain: "storefront",
  title: "الطلب من صفحة الإعلان",
  register: registerLandingOrderRoutes,
});
