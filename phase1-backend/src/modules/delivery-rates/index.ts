import { defineModule } from "../platform-module.js";
import { registerDeliveryRateRoutes } from "./routes.js";

/** One price for every governorate in one step (ع-5), and accepting the suggested ones (ق-476). */
export const deliveryRatesModule = defineModule({
  id: "delivery-rates",
  domain: "orders",
  title: "أسعار التوصيل",
  register: registerDeliveryRateRoutes,
});
