import { defineModule } from "../platform-module.js";
import { registerStoreBrandRoutes } from "./routes.js";

/** Ideas study ك-3: the store's brands, and the storefront browsed by brand. */
export const storeBrandsModule = defineModule({
  id: "store-brands",
  domain: "catalog",
  title: "العلامات التجاريّة",
  register: registerStoreBrandRoutes,
});
