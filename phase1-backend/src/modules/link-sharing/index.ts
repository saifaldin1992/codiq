import { defineModule } from "../platform-module.js";
import { registerLinkSharingRoutes } from "./routes.js";

/** ق-507: the picture a link shows where it is shared — WhatsApp, Facebook, a search engine. */
export const linkSharingModule = defineModule({
  id: "link-sharing",
  domain: "catalog",
  title: "صورة الرابط عند مشاركته",
  register: registerLinkSharingRoutes,
});
