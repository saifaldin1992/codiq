/** ق-483 — «عروض المتجر» on or off, by the signed-in customer's own word. */
import type { CustomerPreferences } from "./storefront-api";
import { storefrontRequest } from "./storefront-request";

export const chooseMarketing = (slug: string, optIn: boolean) =>
  storefrontRequest<{ preferences: CustomerPreferences }>(
    `/api/store/${encodeURIComponent(slug)}/account/preferences/marketing`,
    { method: "PUT", body: JSON.stringify({ optIn }) }
  );
