import { defineModule } from "../platform-module.js";
import { registerOptionListRoutes, registerProductOptionRoutes } from "./routes.js";

/** ق-530: a product's sizes and colours, made in one press; ق-531: the lists saved of them. */
export const productOptionsModule = defineModule({
  id: "product-options",
  domain: "catalog",
  title: "القياسات والألوان",
  register: (app) => {
    registerProductOptionRoutes(app);
    registerOptionListRoutes(app);
  },
});
