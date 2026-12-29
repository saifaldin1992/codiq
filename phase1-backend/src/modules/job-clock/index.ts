import { defineModule } from "../platform-module.js";
import { registerJobClockRoutes } from "./routes.js";

/** ق-574: the door Cloudflare's clock knocks on when the scheduled jobs are due. */
export const jobClockModule = defineModule({
  id: "job-clock",
  domain: "platform",
  title: "موعد المهام التلقائيّة",
  register: registerJobClockRoutes,
});
