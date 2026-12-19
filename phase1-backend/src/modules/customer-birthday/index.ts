import { defineModule } from "../platform-module.js";
import { registerCustomerBirthdayRoutes } from "./routes.js";

/** Decision ق-316 (ت-6): the customer's optional birthday — no automatic coupon. */
export const customerBirthdayModule = defineModule({
  id: "customer-birthday",
  domain: "storefront",
  title: "تاريخ ميلاد الزبون",
  register: registerCustomerBirthdayRoutes,
});
