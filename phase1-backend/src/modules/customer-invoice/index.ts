import { defineModule } from "../platform-module.js";
import { registerCustomerInvoiceRoutes } from "./routes.js";

/** Ideas study ج-8 / B-21: the customer's own invoice, downloaded from their account. */
export const customerInvoiceModule = defineModule({
  id: "customer-invoice",
  domain: "orders",
  title: "فاتورة الزبون",
  register: registerCustomerInvoiceRoutes,
});
