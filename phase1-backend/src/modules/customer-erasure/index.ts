import { defineModule } from "../platform-module.js";
import { registerCustomerErasureRoutes } from "./routes.js";

/** ق-420: a customer deletes his account — who he was goes, what he bought stays. */
export const customerErasureModule = defineModule({
  id: "customer-erasure",
  domain: "identity",
  title: "حذف حساب الزبون",
  register: registerCustomerErasureRoutes,
});
