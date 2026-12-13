import { defineModule } from "../platform-module.js";
import { registerStoreRoleRoutes } from "./routes.js";

/** Ideas study ع-3: roles the store names itself, above store_manager and store_staff. */
export const storeRolesModule = defineModule({
  id: "store-roles",
  domain: "team",
  title: "أدوار الفريق المخصّصة",
  register: registerStoreRoleRoutes,
});
