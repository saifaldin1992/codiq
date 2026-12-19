import { defineModule } from "../platform-module.js";
import { registerWebVitalsRoutes } from "./routes.js";

/** ق-327: anonymous speed numbers from real visitors, and the owner's read of them. */
export const webVitalsModule = defineModule({
  id: "web-vitals",
  domain: "platform",
  title: "سرعة الصفحات عند الزوّار",
  register: registerWebVitalsRoutes,
});
