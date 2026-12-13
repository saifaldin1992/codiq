import { defineModule } from "../platform-module.js";
import { registerInvoiceSettingsRoutes } from "./routes.js";

/** Ideas study ج-8: how the store's invoice looks, chosen beside a live preview. */
export const invoiceSettingsModule = defineModule({
  id: "invoice-settings",
  domain: "orders",
  title: "مخصِّص الفاتورة",
  register: registerInvoiceSettingsRoutes,
});
