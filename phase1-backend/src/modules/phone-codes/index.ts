import { defineModule } from "../platform-module.js";
import { registerPhoneCodeRoutes } from "./routes.js";

/** ق-515: a shopper's number is confirmed by a code before his first order in a store. */
export const phoneCodesModule = defineModule({
  id: "phone-codes",
  domain: "orders",
  title: "تأكيد رقم الزبون",
  register: registerPhoneCodeRoutes,
});
