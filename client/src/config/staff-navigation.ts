/**
 * The store-staff shell's navigation (kept out of the menus the first page reads:
 * only the lazy staff page needs this). Each entry carries the permission that gates it; the
 * filter is presentation only — the server's resolver stays the sole authority.
 */
import { sectionIcon, type SectionIcon } from "@/components/ui/section-icon";
import { t } from "@/i18n";
import type { StorePermissionCode } from "./store-permission-codes";

type StaffNavEntry = {
  id: string;
  label: string;
  icon: SectionIcon;
  /** Appended to /staff/stores/:storeSlug/dashboard — empty string is the home entry. */
  segment: string;
  /** Server permission required to show the entry; null means always visible. */
  permission: StorePermissionCode | null;
  status: "implemented" | "placeholder";
  /**
   * ق-132: the till lives OUTSIDE the staff dashboard shell
   * (/merchant/stores/:slug/till — a full-screen counter surface), so the one
   * entry that points there carries its own path builder instead of a segment.
   */
  path?: (storeSlug: string) => string;
};

const staffNavEntries: StaffNavEntry[] = [
  {
    id: "home",
    label: "الرئيسية",
    icon: sectionIcon("house"),
    segment: "",
    permission: null,
    status: "implemented",
  },
  {
    id: "orders",
    label: "الطلبات",
    icon: sectionIcon("receipt"),
    segment: "orders",
    permission: "orders.view",
    status: "implemented",
  },
  {
    id: "till",
    label: "الكاشير",
    icon: sectionIcon("cash-register"),
    segment: "",
    permission: "pos.sell",
    status: "implemented",
    path: (storeSlug) => `/merchant/stores/${encodeURIComponent(storeSlug)}/till`,
  },
  {
    id: "products",
    label: "المنتجات",
    icon: sectionIcon("package"),
    segment: "products",
    permission: "catalog.products.view",
    status: "implemented",
  },
  // ق-532: the prices in a table; what they cost only for whoever the merchant lets see it.
  {
    id: "price-table",
    label: t("menu.priceTable"),
    icon: sectionIcon("squares-four"),
    segment: "price-table",
    permission: "catalog.products.view",
    status: "implemented",
  },
  {
    id: "inventory",
    label: "المخزون",
    icon: sectionIcon("stack"),
    segment: "inventory",
    permission: "inventory.update",
    status: "implemented",
  },
  // ق-534: counting the shelf.
  {
    id: "stock-count",
    label: t("menu.stockCount"),
    icon: sectionIcon("stack"),
    segment: "stock-count",
    permission: "inventory.update",
    status: "implemented",
  },
  {
    id: "customers",
    label: "الزبائن",
    icon: sectionIcon("users-three"),
    segment: "customers",
    permission: "customers.view",
    status: "implemented",
  },
  // ر-ج (ق-265): the store's team room and one-to-one messages — every member, no permission.
  {
    id: "team-messages",
    label: "رسائل الفريق",
    icon: sectionIcon("chat-circle-dots"),
    segment: "team-messages",
    permission: null,
    status: "implemented",
  },
  {
    id: "messages",
    label: "رسائل الزبائن",
    icon: sectionIcon("chat-circle-dots"),
    segment: "messages",
    permission: "messages.reply",
    status: "implemented",
  },
  // ق-178 (D-84): store_manager held these two codes with no entry behind either.
  {
    id: "trash",
    label: "سلة المحذوفات",
    icon: sectionIcon("trash"),
    segment: "trash",
    permission: "catalog.trash.view",
    status: "implemented",
  },
  {
    id: "activity",
    label: "سجلّ الحركات",
    icon: sectionIcon("clock-counter-clockwise"),
    segment: "activity",
    permission: "catalog.audit.view",
    status: "implemented",
  },
  {
    id: "team",
    label: "فريق المتجر",
    icon: sectionIcon("identification-badge"),
    segment: "team",
    permission: "team.manage",
    status: "implemented",
  },
  {
    id: "settings",
    label: "الإشعارات والإعدادات",
    icon: sectionIcon("gear-six"),
    segment: "settings",
    permission: "settings.manage",
    status: "implemented",
  },
  // Phase 32 (ق-276): the merchant's accountant — his whole dashboard is this page.
  {
    id: "finance",
    label: "الماليّة",
    icon: sectionIcon("wallet"),
    segment: "finance",
    permission: null,
    status: "implemented",
  },
  // Audit 14-ب: the employee's own password and sessions, like every other shell.
  {
    id: "security",
    label: "الأمان",
    icon: sectionIcon("lock-key"),
    segment: "security",
    permission: null,
    status: "implemented",
  },
  {
    id: "sessions",
    label: "الجلسات والأجهزة",
    icon: sectionIcon("devices"),
    segment: "sessions",
    permission: null,
    status: "implemented",
  },
];

export function staffDashboardBase(storeSlug: string): string {
  return `/staff/stores/${encodeURIComponent(storeSlug)}/dashboard`;
}

export function staffEntryPath(storeSlug: string, entry: StaffNavEntry): string {
  if (entry.path) return entry.path(storeSlug);
  return entry.segment
    ? `${staffDashboardBase(storeSlug)}/${entry.segment}`
    : staffDashboardBase(storeSlug);
}

/** Store roles (phase 14) and the merchant-level roles a staff session may carry (phase 32). */
export const STAFF_ROLE_LABELS = {
  store_manager: "مدير متجر",
  store_staff: "موظف متجر",
  merchant_manager: "مدير لدى التاجر",
  merchant_accountant: "محاسب التاجر",
} as const;

/** The entries a merchant's accountant sees (phase 32): his finance and his own account. */
const ACCOUNTANT_ENTRIES = new Set(["finance", "security", "sessions"]);

/** Presentation-only filter: the server already refuses unauthorized requests with 403. */
export function visibleStaffEntries(
  permissions: readonly string[],
  roleCode = ""
): StaffNavEntry[] {
  if (roleCode === "merchant_accountant")
    return staffNavEntries.filter((entry) => ACCOUNTANT_ENTRIES.has(entry.id));
  // The finance page is the accountant's; a merchant-level manager is not in the store's team room.
  const hidden = new Set(
    roleCode === "merchant_manager" ? ["finance", "team-messages"] : ["finance"]
  );
  return staffNavEntries.filter(
    (entry) =>
      !hidden.has(entry.id) && (entry.permission === null || permissions.includes(entry.permission))
  );
}
