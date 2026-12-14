import { defineModule } from "../platform-module.js";
import { registerProductBundleRoutes } from "./routes.js";

/** Ideas study م-4: several products sold together for one price, behind one link. */
export const productBundlesModule = defineModule({
  id: "product-bundles",
  domain: "catalog",
  title: "الحزم",
  register: registerProductBundleRoutes,
});
