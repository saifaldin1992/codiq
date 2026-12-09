import { defineModule } from "../platform-module.js";
import { registerStoreCollectionRoutes } from "./routes.js";

/** Phase 33 (ق-271, ق-279): the store's hand-picked collections, shown as front-page rails. */
export const storeCollectionsModule = defineModule({
  id: "store-collections",
  domain: "catalog",
  title: "مجموعات المتجر اليدويّة",
  register: registerStoreCollectionRoutes,
});
