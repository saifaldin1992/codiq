/** «شنو الجاي» for the merchant (ق-407): what is not built, under the section it will open in. */
import type { ComingPart } from "./nav-types";

export const merchantRoadmap = "/merchant/dashboard/roadmap";

export const merchantComing: ComingPart[] = [
  { word: "menu.home", items: ["coming.shortcuts"] },
  { word: "menu.products", items: ["coming.options", "coming.backInStock"] },
  { word: "menu.customers", items: ["menu.reliability"] },
  { word: "menu.messages", items: ["coming.whatsapp", "coming.messageCredit"] },
  { word: "menu.delivery", items: ["coming.shipments", "coming.couriers"] },
  {
    word: "menu.reports",
    items: ["coming.productReport", "coming.customerReport", "coming.governorates"],
  },
  { word: "menu.marketing", items: ["coming.tools", "coming.offers", "coming.landing"] },
  { word: "menu.store", items: ["coming.storeIdentity"] },
  { word: "menu.settings", items: ["coming.orderLimits", "coming.privacy"] },
];

/** Older addresses and the page each one opens now. */
export const merchantMoved: Readonly<Record<string, string>> = {
  "/merchant/dashboard/stores/manage": "/merchant/dashboard/settings/store",
  "/merchant/dashboard/account/notifications": "/merchant/dashboard/settings/notifications",
  "/merchant/dashboard/account/profile": "/merchant/dashboard/account/security",
  "/merchant/dashboard/account/language": merchantRoadmap,
  "/merchant/dashboard/marketing/offers": merchantRoadmap,
  "/merchant/dashboard/marketing/campaigns": merchantRoadmap,
  "/merchant/dashboard/marketing/communication": merchantRoadmap,
  "/merchant/dashboard/storefront/theme": "/merchant/dashboard/settings/storefront",
  "/merchant/dashboard/storefront/pages": "/merchant/dashboard/settings/pages",
  "/merchant/dashboard/storefront/page-editor": merchantRoadmap,
  "/merchant/dashboard/storefront/navigation": merchantRoadmap,
  "/merchant/dashboard/storefront/media": merchantRoadmap,
  "/merchant/dashboard/storefront/seo": merchantRoadmap,
  "/merchant/dashboard/storefront/publishing-versions": merchantRoadmap,
};
