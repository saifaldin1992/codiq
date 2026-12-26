import { defineModule } from "../platform-module.js";
import { registerProductNumberRoutes } from "./routes.js";

/** ق-537: how many are left of a product and how many were sold, when its merchant shows them. */
export const productNumbersModule = defineModule({
  id: "product-numbers",
  domain: "catalog",
  title: "الباقي والمبيع على المنتج",
  register: registerProductNumberRoutes,
});
