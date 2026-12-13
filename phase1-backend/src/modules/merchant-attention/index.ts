import { defineModule } from "../platform-module.js";
import { registerMerchantAttentionRoutes } from "./routes.js";

/** Ideas study ل-1/ل-2: what waits on the store — the menu's dots and the top bar's counter. */
export const merchantAttentionModule = defineModule({
  id: "merchant-attention",
  domain: "operations",
  title: "ما ينتظر المتجر",
  register: registerMerchantAttentionRoutes,
});
