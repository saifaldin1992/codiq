import { defineModule } from "../platform-module.js";
import { registerEmailChangeRoutes } from "./routes.js";

/** ق-417: the sign-in address changes when the old mailbox and the new one both confirm. */
export const emailChangeModule = defineModule({
  id: "email-change",
  domain: "identity",
  title: "تغيير بريد الدخول بتأكيدين",
  register: registerEmailChangeRoutes,
});
