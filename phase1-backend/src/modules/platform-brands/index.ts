import { defineModule } from "../platform-module.js";
import { registerPlatformBrandRoutes } from "./routes.js";

/** Ideas study ك-3: the platform's brands, and a brand's page in the market. */
export const platformBrandsModule = defineModule({
  id: "platform-brands",
  domain: "catalog",
  title: "علامات المنصّة",
  register: registerPlatformBrandRoutes,
});
