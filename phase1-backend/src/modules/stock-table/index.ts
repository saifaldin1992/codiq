import { defineModule } from "../platform-module.js";
import { registerStockTableRoutes } from "./routes.js";

/** ق-533: every size in the store — on hand, reserved, left to sell — and the same as a file. */
export const stockTableModule = defineModule({
  id: "stock-table",
  domain: "catalog",
  title: "جدول المخزون",
  register: registerStockTableRoutes,
});
