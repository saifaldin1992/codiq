import { defineModule } from "../platform-module.js";
import { registerCustomerReliabilityRoutes } from "./routes.js";

/** ق-365: how often a phone took its parcels across the platform — the top plan's own. */
export const customerReliabilityModule = defineModule({
  id: "customer-reliability",
  domain: "orders",
  title: "موثوقيّة الزبون",
  register: registerCustomerReliabilityRoutes,
});
