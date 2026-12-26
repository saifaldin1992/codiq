/**
 * The owner's menu — ق-407's names in ق-407's order: every day, the platform's work, the platform
 * itself. The same rules as the merchant's (merchant-nav.ts); only the owner's page loads it.
 */
import { sectionIcon } from "@/components/ui/section-icon";
import type { ComingPart, NavGroup, NavMenu } from "./nav-types";

export const ownerHome = "/platform/dashboard";
export const ownerRoadmap = "/platform/dashboard/roadmap";

const daily: NavGroup[] = [
  {
    id: "merchants",
    word: "ownerMenu.merchants",
    icon: sectionIcon("storefront"),
    part: "ownerMenu.partDaily",
    entries: [
      {
        word: "ownerMenu.allMerchants",
        path: "/platform/dashboard/merchants",
        views: [{ word: "ownerMenu.addMerchant", path: "/platform/dashboard/merchants/add" }],
      },
      {
        word: "ownerMenu.registrations",
        path: "/platform/dashboard/merchants/registration-requests",
      },
      { word: "ownerMenu.stores", path: "/platform/dashboard/stores" },
      { word: "ownerMenu.identity", path: "/platform/dashboard/identity" },
      { word: "ownerMenu.agencies", path: "/platform/dashboard/brand-agencies" },
    ],
  },
  {
    id: "orders",
    word: "ownerMenu.orders",
    icon: sectionIcon("receipt"),
    part: "ownerMenu.partDaily",
    entries: [
      { word: "ownerMenu.allOrders", path: "/platform/dashboard/orders" },
      { word: "ownerMenu.actionNeeded", path: "/platform/dashboard/orders/action-needed" },
      { word: "ownerMenu.returns", path: "/platform/dashboard/orders/returns" },
    ],
  },
  {
    id: "customers",
    word: "ownerMenu.customers",
    icon: sectionIcon("users-three"),
    part: "ownerMenu.partDaily",
    entries: [{ word: "ownerMenu.allCustomers", path: "/platform/dashboard/customers" }],
  },
  {
    id: "messages",
    word: "ownerMenu.messages",
    icon: sectionIcon("chat-circle-dots"),
    part: "ownerMenu.partDaily",
    tabs: true,
    entries: [
      {
        word: "ownerMenu.merchantMessages",
        path: "/platform/dashboard/messages",
        views: [{ word: "ownerMenu.assistant", path: "/platform/dashboard/messages/assistant" }],
      },
      { word: "ownerMenu.broadcasts", path: "/platform/dashboard/messages/broadcasts" },
      { word: "ownerMenu.messageCredit", path: "/platform/dashboard/messages/credit" },
      {
        word: "ownerMenu.reports",
        path: "/platform/dashboard/messages/reports",
        views: [
          { word: "ownerMenu.escalations", path: "/platform/dashboard/messages/escalations" },
        ],
      },
      { word: "ownerMenu.complaints", path: "/platform/dashboard/market-support" },
      { word: "ownerMenu.teamMessages", path: "/platform/dashboard/team-messages" },
    ],
  },
];

const work: NavGroup[] = [
  {
    id: "finance",
    word: "ownerMenu.finance",
    icon: sectionIcon("wallet"),
    part: "ownerMenu.partWork",
    entries: [
      { word: "ownerMenu.subscriptions", path: "/platform/dashboard/subscriptions" },
      { word: "ownerMenu.plans", path: "/platform/dashboard/plans" },
      { word: "ownerMenu.upgrades", path: "/platform/dashboard/upgrade-requests" },
      { word: "ownerMenu.commissions", path: "/platform/dashboard/commissions" },
      { word: "ownerMenu.settlements", path: "/platform/dashboard/settlements" },
      { word: "ownerMenu.financialReports", path: "/platform/dashboard/financial-reports" },
      { word: "ownerMenu.payments", path: "/platform/dashboard/market-payments" },
    ],
  },
  {
    id: "market",
    word: "ownerMenu.market",
    icon: sectionIcon("shopping-bag"),
    part: "ownerMenu.partWork",
    entries: [
      { word: "ownerMenu.marketStores", path: "/platform/dashboard/market" },
      { word: "ownerMenu.marketContent", path: "/platform/dashboard/market-content" },
      { word: "ownerMenu.campaigns", path: "/platform/dashboard/market-campaigns" },
      { word: "ownerMenu.marketCoupons", path: "/platform/dashboard/market-coupons" },
      { word: "ownerMenu.wheel", path: "/platform/dashboard/market-wheel" },
      { word: "ownerMenu.reels", path: "/platform/dashboard/market-reels" },
      { word: "ownerMenu.brands", path: "/platform/dashboard/brands" },
      { word: "ownerMenu.imageSearch", path: "/platform/dashboard/market-image-index" },
    ],
  },
];

const setup: NavGroup[] = [
  {
    id: "monitoring",
    word: "ownerMenu.monitoring",
    icon: sectionIcon("heartbeat"),
    part: "ownerMenu.partPlatform",
    tabs: true,
    entries: [
      { word: "ownerMenu.status", path: "/platform/dashboard/status" },
      { word: "ownerMenu.signIns", path: "/platform/dashboard/sign-ins" },
      { word: "ownerMenu.alerts", path: "/platform/dashboard/alerts" },
      { word: "ownerMenu.audit", path: "/platform/dashboard/audit" },
      { word: "ownerMenu.maintenance", path: "/platform/dashboard/maintenance" },
      { word: "ownerMenu.vitals", path: "/platform/dashboard/vitals" },
      { word: "ownerMenu.modules", path: "/platform/dashboard/modules" },
    ],
  },
  {
    id: "face",
    word: "ownerMenu.face",
    icon: sectionIcon("palette"),
    part: "ownerMenu.partPlatform",
    entries: [
      { word: "ownerMenu.look", path: "/platform/dashboard/look" },
      { word: "ownerMenu.testimonials", path: "/platform/dashboard/testimonials" },
      { word: "ownerMenu.legal", path: "/platform/dashboard/legal" },
      { word: "ownerMenu.contact", path: "/platform/dashboard/account/contact" },
    ],
  },
  {
    id: "settings",
    word: "ownerMenu.settings",
    icon: sectionIcon("gear-six"),
    part: "ownerMenu.partPlatform",
    tabs: true,
    entries: [
      { word: "ownerMenu.general", path: "/platform/dashboard/platform-settings" },
      { word: "ownerMenu.services", path: "/platform/dashboard/services" },
      { word: "ownerMenu.staff", path: "/platform/dashboard/platform-staff" },
      {
        word: "ownerMenu.account",
        tab: "ownerMenu.security",
        path: "/platform/dashboard/account/security",
        views: [
          { word: "ownerMenu.devices", path: "/platform/dashboard/account/sessions-devices" },
        ],
      },
      { word: "ownerMenu.coming", path: ownerRoadmap },
    ],
  },
];

export const ownerMenu: NavMenu = {
  home: { word: "ownerMenu.home", path: ownerHome },
  groups: [...daily, ...work, ...setup],
  aside: {
    id: "aside",
    word: "ownerMenu.home",
    icon: sectionIcon("house"),
    part: "ownerMenu.partPlatform",
    entries: [],
  },
};

export const ownerComing: ComingPart[] = [
  { word: "ownerMenu.face", items: ["ownerComing.help"] },
  { word: "ownerMenu.settings", items: ["ownerComing.integrations"] },
];

/** Older addresses and the page each one opens now. */
export const ownerMoved: Readonly<Record<string, string>> = {
  "/platform/dashboard/account/profile": "/platform/dashboard/account/security",
  "/platform/dashboard/account/notifications": "/platform/dashboard/alerts",
  "/platform/dashboard/account/language": ownerRoadmap,
  "/platform/dashboard/developers": ownerRoadmap,
  "/platform/dashboard/domains-links": ownerRoadmap,
  "/platform/dashboard/integrations": ownerRoadmap,
  "/platform/dashboard/invoices": ownerRoadmap,
  "/platform/dashboard/orders/delivery": ownerRoadmap,
  "/platform/dashboard/orders/reports": "/platform/dashboard/financial-reports",
  "/platform/dashboard/payments": "/platform/dashboard/market-payments",
  "/platform/dashboard/site": ownerRoadmap,
  "/platform/dashboard/stores/add": "/platform/dashboard/merchants/add",
  "/platform/dashboard/system-maintenance": "/platform/dashboard/maintenance",
};
