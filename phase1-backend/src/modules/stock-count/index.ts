import { defineModule } from "../platform-module.js";
import { registerStockCountRoutes } from "./routes.js";

/** ق-534: counting the shelf, the difference, and its correction once the merchant agrees. */
export const stockCountModule = defineModule({
  id: "stock-count",
  domain: "catalog",
  title: "جرد المخزون",
  register: registerStockCountRoutes,
});
