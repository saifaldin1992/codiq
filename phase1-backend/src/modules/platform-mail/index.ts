import { defineModule } from "../platform-module.js";
import { registerPlatformMailRoutes } from "./routes.js";

/** ق-427 — the messages that never arrived, and «أعد الإرسال». */
export const platformMailModule = defineModule({
  id: "platform-mail",
  domain: "platform",
  title: "رسائل لم تصل",
  register: registerPlatformMailRoutes,
});
