import { defineModule } from "../platform-module.js";
import { registerPlatformCustomersRoutes } from "./routes.js";

/** و-2 / و-3 (ق-366): every phone that entered the platform, and its internal number. */
export const platformCustomersModule = defineModule({
  id: "platform-customers",
  domain: "platform",
  title: "زبائن المنصّة",
  register: registerPlatformCustomersRoutes,
});
