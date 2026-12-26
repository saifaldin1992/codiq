import { defineModule } from "../platform-module.js";
import { registerTillReturnRoutes } from "./routes/returns.js";
import { registerTillRoutes } from "./routes.js";

/** ق-520: what the counter does beside the sale itself (http/routes/pos.ts). */
export const tillModule = defineModule({
  id: "till",
  domain: "pos",
  title: "شاشة الكاشير",
  register(app) {
    registerTillRoutes(app);
    registerTillReturnRoutes(app);
  },
});
