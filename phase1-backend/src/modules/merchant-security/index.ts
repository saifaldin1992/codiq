import { defineModule } from "../platform-module.js";
import { registerMerchantSecurityRoutes } from "./routes.js";

/** Ideas study ح-1: the merchant's optional second factor (an authenticator app). */
export const merchantSecurityModule = defineModule({
  id: "merchant-security",
  domain: "identity",
  title: "التحقّق بخطوتين للتاجر",
  register: registerMerchantSecurityRoutes,
});
