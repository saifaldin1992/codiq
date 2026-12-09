import { defineModule } from "../platform-module.js";
import { registerMerchantTeamRoutes } from "./routes.js";

/** Phase 32 (ق-270, ق-276): the merchant's own team above his stores — managers, accountants. */
export const merchantTeamModule = defineModule({
  id: "merchant-team",
  domain: "team",
  title: "فريق التاجر: المدير والمحاسب",
  register: registerMerchantTeamRoutes,
});
