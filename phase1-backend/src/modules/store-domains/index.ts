import { defineModule } from "../platform-module.js";
import { registerDomainRoutes } from "./routes.js";

/** ق-334 (24-ب): the merchant's own domain — TXT proof, CNAME, certificate, then live. */
export const storeDomainsModule = defineModule({
  id: "store-domains",
  domain: "identity",
  title: "دومين المتجر الخاصّ",
  register: registerDomainRoutes,
});
