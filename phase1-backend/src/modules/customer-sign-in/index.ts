import { defineModule } from "../platform-module.js";
import { registerCustomerSignInRoutes } from "./routes.js";

/** ق-519 (ق-448): a store's customer enters by his number or his email, by a code or a password. */
export const customerSignInModule = defineModule({
  id: "customer-sign-in",
  domain: "identity",
  title: "دخول الزبون برمز في متجر التاجر",
  register: registerCustomerSignInRoutes,
});
