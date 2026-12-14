import { defineModule } from "../platform-module.js";
import { registerPlanSwitchRoutes } from "./routes.js";

/** Ideas study ل-13: the features a plan opens, and the screens that show what it does not. */
export const planSwitchesModule = defineModule({
  id: "plan-switches",
  domain: "finance",
  title: "ميزات الباقة",
  register: registerPlanSwitchRoutes,
});
