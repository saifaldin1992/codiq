/**
 * The merchant's menu — ق-407's names in ق-407's order: what he opens every day, the work of the
 * shop, then its setup. A screen has one place, and what is not built is on «شنو الجاي» alone
 * (merchant-coming.ts). `pnpm screens:guard` holds the menu and the screens to each other.
 *
 * The first page of the site lists these names too, so this file ships with it (ق-137): only the
 * menu belongs here.
 */
import { sectionIcon } from "@/components/ui/section-icon";
import type { NavGroup, NavMenu } from "./nav-types";

export const merchantHome = "/merchant/dashboard";
/** Outside the dashboard's frame: the shell turns it into the store's own till address. */
export const merchantTill = "/merchant/dashboard/till";

const daily: NavGroup[] = [
  {
    id: "orders",
    word: "menu.orders",
    icon: sectionIcon("receipt"),
    part: "menu.partDaily",
    entries: [
      { word: "menu.allOrders", path: "/merchant/dashboard/orders" },
      { word: "menu.actionNeeded", path: "/merchant/dashboard/orders/action-needed" },
      { word: "menu.manualOrder", path: "/merchant/dashboard/orders/manual" },
      {
        word: "menu.carts",
        path: "/merchant/dashboard/customers/abandoned-carts",
        capability: "marketing.abandoned_carts",
      },
      {
        word: "menu.returns",
        path: "/merchant/dashboard/orders/returns",
        capability: "cx.returns",
      },
      { word: "menu.orderSettings", path: "/merchant/dashboard/settings/invoice" },
    ],
  },
  {
    id: "products",
    word: "menu.products",
    icon: sectionIcon("package"),
    part: "menu.partDaily",
    entries: [
      {
        word: "menu.allProducts",
        path: "/merchant/dashboard/products",
        views: [
          { word: "menu.addProduct", path: "/merchant/dashboard/products/add" },
          { word: "menu.priceTable", path: "/merchant/dashboard/products/table" },
          {
            word: "menu.importExport",
            path: "/merchant/dashboard/products/import-export",
            capability: "data.csv",
          },
        ],
      },
      {
        word: "menu.categoriesBrands",
        tab: "menu.categories",
        path: "/merchant/dashboard/products/categories",
        views: [{ word: "menu.brands", path: "/merchant/dashboard/products/brands" }],
      },
      { word: "menu.bundles", path: "/merchant/dashboard/products/bundles" },
      {
        word: "menu.inventory",
        path: "/merchant/dashboard/products/inventory",
        views: [
          { word: "menu.stockCount", path: "/merchant/dashboard/products/count" },
          { word: "menu.forecast", path: "/merchant/dashboard/products/forecast" },
        ],
      },
      { word: "menu.movements", path: "/merchant/dashboard/products/movements" },
    ],
  },
  {
    id: "customers",
    word: "menu.customers",
    icon: sectionIcon("users-three"),
    part: "menu.partDaily",
    entries: [
      {
        word: "menu.allCustomers",
        path: "/merchant/dashboard/customers",
        views: [{ word: "menu.addCustomer", path: "/merchant/dashboard/customers/add" }],
      },
      { word: "menu.customerGroups", path: "/merchant/dashboard/customers/groups" },
      {
        word: "menu.reviews",
        path: "/merchant/dashboard/products/reviews",
        capability: "cx.reviews",
      },
    ],
  },
  {
    id: "messages",
    word: "menu.messages",
    icon: sectionIcon("chat-circle-dots"),
    part: "menu.partDaily",
    entries: [
      { word: "menu.customerMessages", path: "/merchant/dashboard/orders/messages" },
      { word: "menu.tickets", path: "/merchant/dashboard/orders/support-tickets" },
      { word: "menu.teamMessages", path: "/merchant/dashboard/orders/team" },
      { word: "menu.codiqMessages", path: "/merchant/dashboard/orders/codiq" },
      { word: "menu.messageCredit", path: "/merchant/dashboard/orders/message-credit" },
    ],
  },
];

const work: NavGroup[] = [
  {
    id: "delivery",
    word: "menu.delivery",
    icon: sectionIcon("truck"),
    part: "menu.partWork",
    entries: [
      {
        word: "menu.rates",
        path: "/merchant/dashboard/settings/shipping",
        capability: "delivery.rates",
      },
      { word: "menu.couriers", path: "/merchant/dashboard/settings/couriers" },
    ],
  },
  {
    id: "finance",
    word: "menu.finance",
    icon: sectionIcon("wallet"),
    part: "menu.partWork",
    entries: [
      // ق-246, ق-408: what each courier company holds of his cash.
      {
        word: "menu.deliveryCash",
        path: "/merchant/dashboard/orders/delivery",
        capability: "delivery.handover",
      },
      { word: "menu.settlements", path: "/merchant/dashboard/orders/settlements" },
      { word: "menu.subscription", path: "/merchant/dashboard/settings/subscription" },
    ],
  },
  {
    id: "reports",
    word: "menu.reports",
    icon: sectionIcon("chart-bar"),
    part: "menu.partWork",
    entries: [
      {
        word: "menu.sales",
        path: "/merchant/dashboard/orders/reports",
        capability: "data.analytics",
      },
      {
        word: "menu.monthly",
        path: "/merchant/dashboard/marketing/monthly",
        capability: "data.monthly_report",
      },
    ],
  },
  {
    id: "marketing",
    word: "menu.marketing",
    icon: sectionIcon("megaphone"),
    part: "menu.partWork",
    entries: [
      {
        word: "menu.coupons",
        path: "/merchant/dashboard/marketing/coupons",
        capability: "offers.coupons",
        views: [
          {
            word: "menu.couponReports",
            path: "/merchant/dashboard/marketing/reports",
            capability: "data.analytics",
          },
        ],
      },
      { word: "menu.push", path: "/merchant/dashboard/marketing/push" },
      {
        word: "menu.loyalty",
        path: "/merchant/dashboard/settings/loyalty",
        capability: "offers.loyalty",
      },
      {
        word: "menu.pixels",
        path: "/merchant/dashboard/settings/integrations",
        capability: "marketing.pixels",
      },
    ],
  },
  {
    id: "till",
    word: "menu.till",
    icon: sectionIcon("cash-register"),
    part: "menu.partWork",
    path: merchantTill,
    needs: "till",
    entries: [],
  },
];

const setup: NavGroup[] = [
  {
    id: "store",
    word: "menu.store",
    icon: sectionIcon("storefront"),
    part: "menu.partSetup",
    tabs: true,
    entries: [
      // ق-199/ق-204: what a shopper sees that differs from shop to shop is edited here alone.
      { word: "menu.identity", path: "/merchant/dashboard/settings/look" },
      { word: "menu.look", path: "/merchant/dashboard/settings/storefront" },
      { word: "menu.collections", path: "/merchant/dashboard/settings/collections" },
      { word: "menu.pages", path: "/merchant/dashboard/settings/pages" },
      { word: "menu.storeInfo", path: "/merchant/dashboard/settings/store" },
      { word: "menu.domain", path: "/merchant/dashboard/settings/domain" },
    ],
  },
  {
    id: "market",
    word: "menu.market",
    icon: sectionIcon("shopping-bag"),
    part: "menu.partSetup",
    tabs: true,
    needs: "market",
    entries: [
      { word: "menu.marketProfile", path: "/merchant/dashboard/settings/market" },
      { word: "menu.marketCatalog", path: "/merchant/dashboard/products/market" },
      { word: "menu.marketDeals", path: "/merchant/dashboard/products/market-deals" },
      { word: "menu.marketReels", path: "/merchant/dashboard/products/market-reels" },
    ],
  },
  {
    id: "settings",
    word: "menu.settings",
    icon: sectionIcon("gear-six"),
    part: "menu.partSetup",
    tabs: true,
    entries: [
      { word: "menu.payments", path: "/merchant/dashboard/settings/payments" },
      {
        word: "menu.team",
        tab: "menu.storeTeam",
        path: "/merchant/dashboard/stores/team",
        capability: "team.staff",
        views: [{ word: "menu.managers", path: "/merchant/dashboard/account/team" }],
      },
      { word: "menu.notifications", path: "/merchant/dashboard/settings/notifications" },
      { word: "menu.activity", path: "/merchant/dashboard/settings/activity" },
      {
        word: "menu.account",
        tab: "menu.security",
        path: "/merchant/dashboard/account/security",
        views: [{ word: "menu.devices", path: "/merchant/dashboard/account/sessions-devices" }],
      },
      { word: "menu.privacy", path: "/merchant/dashboard/settings/privacy" }, // ق-505
      { word: "menu.trash", path: "/merchant/dashboard/settings/trash" },
      // ق-323, ق-331: the owner's own integrations; staff never see this menu.
      {
        word: "menu.integrations",
        tab: "menu.apiKeys",
        path: "/merchant/dashboard/settings/api-keys",
        views: [{ word: "menu.webhooks", path: "/merchant/dashboard/settings/webhooks" }],
      },
      { word: "menu.pos", path: "/merchant/dashboard/settings/pos", capability: "pos.devices" },
      // ق-251, ق-249: what applies to this store and who decided it, then what works in it now.
      {
        word: "menu.limits",
        tab: "menu.rules",
        path: "/merchant/dashboard/settings/config",
        views: [{ word: "menu.services", path: "/merchant/dashboard/settings/services" }],
      },
    ],
  },
];

export const merchantMenu: NavMenu = {
  home: { word: "menu.home", path: merchantHome },
  groups: [...daily, ...work, ...setup],
  aside: {
    id: "aside",
    word: "menu.home",
    icon: sectionIcon("sparkle"),
    part: "menu.partSetup",
    entries: [
      { word: "menu.coming", path: "/merchant/dashboard/roadmap" },
      // His stores open from the switcher at the menu's head (ق-407).
      {
        word: "menu.stores",
        path: "/merchant/dashboard/stores",
        views: [{ word: "menu.createStore", path: "/merchant/dashboard/stores/create" }],
      },
      // ق-365: listed again when the lawyer's answer opens it (ق-407).
      { word: "menu.reliability", path: "/merchant/dashboard/reliability" },
    ],
  },
};
