import { defineModule } from "../platform-module.js";
import { registerMarketingChoiceRoutes } from "./routes.js";

/** ق-483: the customer stops a store's offers, or takes them back, from «تفضيلاتي». */
export const marketingChoiceModule = defineModule({
  id: "marketing-choice",
  domain: "storefront",
  title: "عروض المتجر باختيار الزبون",
  register: registerMarketingChoiceRoutes,
});
