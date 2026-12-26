import { defineModule } from "../platform-module.js";
import { registerBrandAgencyRoutes } from "./routes.js";

/** ق-538: «وكيل معتمد», for one brand, once the platform's owner has seen its paper. */
export const brandAgencyModule = defineModule({
  id: "brand-agency",
  domain: "catalog",
  title: "وكيل معتمد لعلامة",
  register: registerBrandAgencyRoutes,
});
