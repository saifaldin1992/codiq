import { defineModule } from "../platform-module.js";
import { registerStoreCourierRoutes } from "./routes.js";

/** Ideas study ج-10: the store's own couriers — name, phone, the governorates they cover. */
export const storeCouriersModule = defineModule({
  id: "store-couriers",
  domain: "orders",
  title: "مندوبي المتجر",
  register: registerStoreCourierRoutes,
});
