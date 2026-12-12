import { defineModule } from "../platform-module.js";
import { registerDeliveryRateRoutes } from "./routes.js";

/** Ideas study ع-5: one delivery price applied to every governorate in one step. */
export const deliveryRatesModule = defineModule({
  id: "delivery-rates",
  domain: "orders",
  title: "أسعار التوصيل",
  register: registerDeliveryRateRoutes,
});
