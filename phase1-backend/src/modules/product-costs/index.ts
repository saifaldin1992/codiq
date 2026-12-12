import { defineModule } from "../platform-module.js";
import { registerProductCostRoutes } from "./routes.js";

/** Ideas study ج-2: each variant's cost (private), and the goods profit on what was sold. */
export const productCostsModule = defineModule({
  id: "product-costs",
  domain: "catalog",
  title: "الكلفة والربح",
  register: registerProductCostRoutes,
});
