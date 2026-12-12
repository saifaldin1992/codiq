import { defineModule } from "../platform-module.js";
import { registerOrderBoardRoutes } from "./routes.js";

/** Ideas study ع-2: the orders list's status-tab counts under the filters on screen. */
export const orderBoardModule = defineModule({
  id: "order-board",
  domain: "orders",
  title: "عدّادات قائمة الطلبات",
  register: registerOrderBoardRoutes,
});
