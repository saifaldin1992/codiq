import { defineModule } from "../platform-module.js";
import { registerProductPreviewRoutes } from "./routes.js";

/** Phase 33 (ق-271, ق-281): a 24-hour link that shows an unpublished product before shoppers. */
export const productPreviewsModule = defineModule({
  id: "product-previews",
  domain: "catalog",
  title: "رابط معاينة المنتج",
  register: registerProductPreviewRoutes,
});
