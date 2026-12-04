import { defineModule } from "../platform-module.js";
import { registerPlatformLegalRoutes } from "./routes.js";

/** The platform's terms of use, privacy policy and merchant terms — owner-edited, versioned. */
export const platformLegalModule = defineModule({
  id: "platform-legal",
  domain: "platform",
  title: "الشروط والخصوصية",
  register: registerPlatformLegalRoutes,
});
