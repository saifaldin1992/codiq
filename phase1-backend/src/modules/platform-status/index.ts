import { defineModule } from "../platform-module.js";
import { registerStatusRoutes } from "./routes.js";

/** ق-332 (24، D-60): the public status page — verdicts, incidents, maintenance. */
export const platformStatusModule = defineModule({
  id: "platform-status",
  domain: "platform",
  title: "صفحة حالة المنصّة",
  register: registerStatusRoutes,
});
