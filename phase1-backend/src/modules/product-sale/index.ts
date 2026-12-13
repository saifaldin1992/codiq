import { defineModule } from "../platform-module.js";
import { registerProductSaleRoutes } from "./routes.js";

/** Ideas study ك-4: a product's sale between two dates; the price comes back by itself. */
export const productSaleModule = defineModule({
  id: "product-sale",
  domain: "catalog",
  title: "الخصم المجدول",
  register: registerProductSaleRoutes,
});
