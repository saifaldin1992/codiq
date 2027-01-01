import { defineModule } from "../platform-module.js";
import { registerAdsCatalogRoutes } from "./routes.js";

/** ق-569: a store's products as one file that Meta and TikTok open by themselves every hour. */
export const adsCatalogModule = defineModule({
  id: "ads-catalog",
  domain: "catalog",
  title: "ملف المنتجات للإعلانات",
  register: registerAdsCatalogRoutes,
});
