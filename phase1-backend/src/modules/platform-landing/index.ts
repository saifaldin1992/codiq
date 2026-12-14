import { defineModule } from "../platform-module.js";
import { registerPlatformLandingRoutes } from "./routes.js";

/** Ideas study ع-13: the landing page's testimonials and live numbers. */
export const platformLandingModule = defineModule({
  id: "platform-landing",
  domain: "platform",
  title: "الصفحة التعريفيّة",
  register: registerPlatformLandingRoutes,
});
