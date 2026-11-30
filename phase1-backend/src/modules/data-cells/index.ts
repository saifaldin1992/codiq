import { defineModule } from "../platform-module.js";
import { registerDataCellsRoutes } from "./routes.js";

export const dataCellsModule = defineModule({
  id: "data-cells",
  domain: "platform",
  title: "بيئات البيانات ومكان كلّ متجر فيها",
  register: registerDataCellsRoutes,
});
