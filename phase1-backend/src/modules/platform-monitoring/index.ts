import { defineModule } from "../platform-module.js";
import { registerPlatformMonitoringRoutes } from "./routes.js";

/** ق-529: the owner's light, the faults, the sign-ins and the open devices, and his alerts. */
export const platformMonitoringModule = defineModule({
  id: "platform-monitoring",
  domain: "platform",
  title: "مراقبة المنصّة",
  register: registerPlatformMonitoringRoutes,
});
