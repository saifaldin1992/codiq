import { defineModule } from "../platform-module.js";
import { registerMerchantProfileRoutes } from "./routes.js";

/** Ideas study ع-11: the merchant's own profile — name and business name, edited in place. */
export const merchantProfileModule = defineModule({
  id: "merchant-profile",
  domain: "identity",
  title: "الملفّ الشخصيّ للتاجر",
  register: registerMerchantProfileRoutes,
});
