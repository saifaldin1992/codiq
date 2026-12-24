import { defineModule } from "../platform-module.js";
import { registerApiKeyRoutes } from "./routes.js";

/** ق-323 (ت-9): a store's API keys — catalogue, stock and orders, read and write. */
export const apiKeysModule = defineModule({
  id: "api-keys",
  domain: "identity",
  title: "مفاتيح الربط للمتجر",
  register: registerApiKeyRoutes,
});
