import { defineModule } from "../platform-module.js";
import { registerStoreLookRoutes } from "./routes.js";

/** ق-509: a store's logo, colour, font, phone icon and cover, kept together by one save. */
export const storeLookModule = defineModule({
  id: "store-look",
  domain: "storefront",
  title: "هوية المتجر",
  register: registerStoreLookRoutes,
});
