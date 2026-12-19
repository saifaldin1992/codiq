import { defineModule } from "../platform-module.js";
import { registerReturnPolicyRoutes } from "./routes.js";

/** Decision ق-315 (س-8): each store's return window, 7 days from delivery by default. */
export const returnPolicyModule = defineModule({
  id: "return-policy",
  domain: "orders",
  title: "مدّة الإرجاع في المتجر",
  register: registerReturnPolicyRoutes,
});
