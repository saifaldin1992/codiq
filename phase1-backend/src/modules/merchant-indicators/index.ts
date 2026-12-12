import { defineModule } from "../platform-module.js";
import { registerMerchantIndicatorRoutes } from "./routes.js";

/** Ideas study ج-3: the home page's indicators beside the period before. */
export const merchantIndicatorsModule = defineModule({
  id: "merchant-indicators",
  domain: "orders",
  title: "مؤشّرات الرئيسيّة",
  register: registerMerchantIndicatorRoutes,
});
