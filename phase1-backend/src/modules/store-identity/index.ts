import { defineModule } from "../platform-module.js";
import { registerStoreIdentityRoutes } from "./routes.js";

/** Ideas study ل-6 (ق-289): identity verification, the condition for staying in the market. */
export const storeIdentityModule = defineModule({
  id: "store-identity",
  domain: "platform",
  title: "توثيق الهويّة",
  register: registerStoreIdentityRoutes,
});
