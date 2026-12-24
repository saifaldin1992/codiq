/** The merchant's settings group — split from navigation.ts, which lists it in its place. */
import { sectionIcon } from "@/components/ui/section-icon";
import { t } from "@/i18n";
import type { NavGroup } from "./navigation";

export const merchantSettingsGroup: NavGroup = {
  id: "settings",
  label: t("settingsNav.group"),
  icon: sectionIcon("gear-six"),
  entries: [
    // ق-199/ق-204: the shop's FACE first — everything a shopper sees that differs from shop to
    // shop (name, logo, slides, contact, policies, home sections…) is edited here and only here.
    {
      label: t("settingsNav.storefront"),
      path: "/merchant/dashboard/settings/storefront",
      status: "implemented",
    },
    // ق-279 (المرحلة 33): hand-picked collections, each a rail on the front page.
    {
      label: t("settingsNav.collections"),
      path: "/merchant/dashboard/settings/collections",
      status: "implemented",
    },
    {
      label: t("settingsNav.store"),
      path: "/merchant/dashboard/settings/store",
      status: "implemented",
    },
    // Marketplace M1: the store in the shared market — listing, place, hours, cover, reputation.
    {
      label: t("settingsNav.market"),
      path: "/merchant/dashboard/settings/market",
      status: "implemented",
    },
    // ق-249 (المرحلة 29): what works in this store right now, and why not when not.
    {
      label: t("settingsNav.services"),
      path: "/merchant/dashboard/settings/services",
      status: "implemented",
    },
    // ق-251: the configuration hierarchy as the merchant reads it, and his own level of it.
    {
      label: t("settingsNav.config"),
      path: "/merchant/dashboard/settings/config",
      status: "implemented",
    },
    // ق-209: real switches — cash, wallet transfers, and the gateways that wait for 25أ.
    {
      label: t("settingsNav.payments"),
      path: "/merchant/dashboard/settings/payments",
      status: "implemented",
    },
    {
      label: t("settingsNav.delivery"),
      path: "/merchant/dashboard/settings/shipping",
      status: "implemented",
      capability: "delivery.rates",
    },
    { label: t("invoice"), path: "/merchant/dashboard/settings/invoice", status: "implemented" },
    {
      label: t("settingsNav.notifications"),
      path: "/merchant/dashboard/settings/notifications",
      status: "implemented",
    },
    // ق-166: without this entry `loyaltyEnabled` never left false in any store.
    {
      label: t("settingsNav.loyalty"),
      path: "/merchant/dashboard/settings/loyalty",
      status: "implemented",
      capability: "offers.loyalty",
    },
    {
      label: t("settingsNav.integrations"),
      path: "/merchant/dashboard/settings/integrations",
      status: "implemented",
      capability: "marketing.pixels",
    },
    {
      label: t("settingsNav.pos"),
      path: "/merchant/dashboard/settings/pos",
      status: "implemented",
      capability: "pos.devices",
    },
    {
      label: t("settingsNav.team"),
      path: "/merchant/dashboard/stores/team",
      status: "implemented",
      capability: "team.staff",
    },
    // ق-323 (ت-9): the owner's keys for his own integrations; staff never see this menu.
    {
      label: t("apiKeys.title"),
      path: "/merchant/dashboard/settings/api-keys",
      status: "implemented",
    },
    // ق-331 (24-د): the owner's addresses that hear about orders the moment they happen.
    {
      label: t("webhooks.title"),
      path: "/merchant/dashboard/settings/webhooks",
      status: "implemented",
    },
    // ق-334 (24-ب): the store on the owner's own domain, certificate included.
    {
      label: t("domains.title"),
      path: "/merchant/dashboard/settings/domain",
      status: "implemented",
    },
    {
      label: t("settingsNav.trash"),
      path: "/merchant/dashboard/settings/trash",
      status: "implemented",
    },
  ],
};
