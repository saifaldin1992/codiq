import { defineModule } from "../platform-module.js";
import { registerProductImageRoutes } from "./routes.js";

/** ق-478: the pictures of a product already saved — removed, and put in order. */
export const productImagesModule = defineModule({
  id: "product-images",
  domain: "catalog",
  title: "صور المنتج",
  register: registerProductImageRoutes,
});
