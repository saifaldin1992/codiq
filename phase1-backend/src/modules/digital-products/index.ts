import { defineModule } from "../platform-module.js";
import { registerDigitalProductRoutes } from "./routes.js";

/** Digital products: codes or content handed to the buyer once the order is paid. */
export const digitalProductsModule = defineModule({
  id: "digital-products",
  domain: "catalog",
  title: "المنتجات الرقميّة",
  register: registerDigitalProductRoutes,
});
