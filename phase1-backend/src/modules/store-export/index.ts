import { defineModule } from "../platform-module.js";
import { registerStoreExportRoutes } from "./routes.js";

/** Ideas study ح-6: the store's full copy, one ZIP, for the owner only. */
export const storeExportModule = defineModule({
  id: "store-export",
  domain: "operations",
  title: "النسخة الكاملة من بيانات المتجر",
  register: registerStoreExportRoutes,
});
