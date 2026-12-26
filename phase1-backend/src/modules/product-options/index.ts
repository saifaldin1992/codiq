import { defineModule } from "../platform-module.js";
import { registerProductOptionRoutes } from "./routes.js";

/** ق-530: a product's sizes and colours, every combination made in one press. */
export const productOptionsModule = defineModule({
  id: "product-options",
  domain: "catalog",
  title: "القياسات والألوان",
  register: registerProductOptionRoutes,
});
