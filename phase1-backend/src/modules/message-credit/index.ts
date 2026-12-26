import { defineModule } from "../platform-module.js";
import { registerMessageCreditRoutes } from "./routes.js";

/** ق-516: what a merchant has left to send codes with, and what the owner adds to it. */
export const messageCreditModule = defineModule({
  id: "message-credit",
  domain: "finance",
  title: "رصيد الرسائل",
  register: registerMessageCreditRoutes,
});
