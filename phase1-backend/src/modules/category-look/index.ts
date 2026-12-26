import { defineModule } from "../platform-module.js";
import { registerCategoryLookRoutes } from "./routes.js";

/** ق-535: a category's picture, its place, and whether shoppers see it. */
export const categoryLookModule = defineModule({
  id: "category-look",
  domain: "catalog",
  title: "أقسام المتجر",
  register: registerCategoryLookRoutes,
});
