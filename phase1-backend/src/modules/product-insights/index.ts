import { defineModule } from "../platform-module.js";
import { registerProductInsightRoutes } from "./routes.js";

/** Ideas study K-7: one product's own page for the merchant: sales, profit, rating, orders. */
export const productInsightsModule = defineModule({
  id: "product-insights",
  domain: "catalog",
  title: "أداء المنتج",
  register: registerProductInsightRoutes,
});
