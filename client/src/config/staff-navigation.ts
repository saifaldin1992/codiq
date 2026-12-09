/**
 * The store-staff shell's navigation (moved out of ./navigation, which Home.tsx imports eagerly:
 * only the lazy staff page needs this). Each entry carries the permission that gates it; the
 * filter is presentation only — the server's resolver stays the sole authority.
 */
import {
  Banknote,
  Boxes,
  CircleUserRound,
  ClipboardList,
  MessagesSquare,
  MonitorSmartphone,
  PackageSearch,
  ScrollText,
  Settings2,
  ShieldCheck,
  Store,
  Trash2,
  UsersRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { StorePermissionCode } from "./navigation";

export type StaffNavEntry = {
  id: string;
  label: string;
  icon: LucideIcon;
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
    icon: CircleUserRound,
    segment: "",
    permission: null,
    status: "implemented",
  },
  {
    id: "orders",
    label: "الطلبات",
    icon: ClipboardList,
    segment: "orders",
    permission: "orders.view",
    status: "implemented",
  },
  {
    id: "till",
    label: "الكاشير",
    icon: Store,
    segment: "",
    permission: "pos.sell",
    status: "implemented",
    path: (storeSlug) => `/merchant/stores/${encodeURIComponent(storeSlug)}/till`,
  },
  {
    id: "products",
    label: "المنتجات",
    icon: PackageSearch,
    segment: "products",
    permission: "catalog.products.view",
    status: "implemented",
  },
  {
    id: "inventory",
    label: "المخزون",
    icon: Boxes,
    segment: "inventory",
    permission: "inventory.update",
    status: "implemented",
  },
  {
    id: "customers",
    label: "العملاء",
    icon: UsersRound,
    segment: "customers",
    permission: "customers.view",
    status: "implemented",
  },
  // ر-ج (ق-265): the store's team room and one-to-one messages — every member, no permission.
  {
    id: "team-messages",
    label: "رسائل الفريق",
    icon: MessagesSquare,
    segment: "team-messages",
    permission: null,
    status: "implemented",
  },
  {
    id: "messages",
    label: "رسائل الزبائن",
    icon: MessagesSquare,
    segment: "messages",
    permission: "messages.reply",
    status: "implemented",
  },
  // ق-178 (D-84): store_manager held these two codes with no entry behind either.
  {
    id: "trash",
    label: "سلة المحذوفات",
    icon: Trash2,
    segment: "trash",
    permission: "catalog.trash.view",
    status: "implemented",
  },
  {
    id: "activity",
    label: "سجل النشاط",
    icon: ScrollText,
    segment: "activity",
    permission: "catalog.audit.view",
    status: "implemented",
  },
  {
    id: "team",
    label: "فريق المتجر",
    icon: UsersRound,
    segment: "team",
    permission: "team.manage",
    status: "implemented",
  },
  {
    id: "settings",
    label: "الإشعارات والإعدادات",
    icon: Settings2,
    segment: "settings",
    permission: "settings.manage",
    status: "implemented",
  },
  // Phase 32 (ق-276): the merchant's accountant — his whole dashboard is this page.
  {
    id: "finance",
    label: "الماليّة",
    icon: Banknote,
    segment: "finance",
    permission: null,
    status: "implemented",
  },
  // Audit 14-ب: the employee's own password and sessions, like every other shell.
  {
    id: "security",
    label: "الأمان",
    icon: ShieldCheck,
    segment: "security",
    permission: null,
    status: "implemented",
  },
  {
    id: "sessions",
    label: "الجلسات والأجهزة",
    icon: MonitorSmartphone,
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
