import { defineModule } from "../platform-module.js";
import { registerDeliveryStageRoutes } from "./routes.js";

/** Ideas study ع-1: the delivery stages a store uses, from one fixed list (ق-287). */
export const deliveryStagesModule = defineModule({
  id: "delivery-stages",
  domain: "orders",
  title: "مراحل التوصيل المستخدمة",
  register: registerDeliveryStageRoutes,
});
