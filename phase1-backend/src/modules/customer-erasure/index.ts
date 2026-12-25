import { defineModule } from "../platform-module.js";
import { registerCustomerErasureRoutes, registerStoreErasureRoutes } from "./routes.js";

/**
 * ق-420: a customer deletes his account — who he was goes, what he bought stays. ق-505: he may
 * ask the store for it without an account, and the store may do it for him.
 */
export const customerErasureModule = defineModule({
  id: "customer-erasure",
  domain: "identity",
  title: "حذف حساب الزبون",
  register(app) {
    registerCustomerErasureRoutes(app);
    registerStoreErasureRoutes(app);
  },
});
