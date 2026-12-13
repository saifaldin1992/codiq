import { defineModule } from "../platform-module.js";
import { registerCustomerGroupRoutes } from "./routes.js";

/** Ideas study ت-2: the customer groups a merchant keeps by hand. */
export const customerGroupsModule = defineModule({
  id: "customer-groups",
  domain: "marketing",
  title: "مجموعات العملاء",
  register: registerCustomerGroupRoutes,
});
