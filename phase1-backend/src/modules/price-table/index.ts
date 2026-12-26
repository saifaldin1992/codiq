import { defineModule } from "../platform-module.js";
import { registerPriceTableRoutes } from "./routes.js";

/** ق-532: the products in a table with what each costs and earns; many prices change at once. */
export const priceTableModule = defineModule({
  id: "price-table",
  domain: "catalog",
  title: "جدول المنتجات",
  register: registerPriceTableRoutes,
});
