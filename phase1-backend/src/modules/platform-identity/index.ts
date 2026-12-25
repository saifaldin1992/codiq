import { defineModule } from "../platform-module.js";
import { registerPlatformIdentityRoutes } from "./routes.js";

export { identityPictureKeys } from "./service.js";
export { dressShell, identityAsset, IDENTITY_ASSETS } from "./shell.js";

/** Codiq's own look: colours, font, buttons, logo and icon — owner-published, versioned. */
export const platformIdentityModule = defineModule({
  id: "platform-identity",
  domain: "platform",
  title: "الهوية البصرية",
  register: registerPlatformIdentityRoutes,
});
