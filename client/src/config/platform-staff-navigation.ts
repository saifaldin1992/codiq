/**
 * codiq المرحلة 19-ب — the navigation source for the platform-staff shell.
 *
 * A SEPARATE module from the other menus: it is imported only by the lazy platform-staff pages,
 * so it rides their chunk and the first page's stays unchanged (ق-137).
 * The PlatformPermissionCode type lives in ./platform-permission-labels beside the names
 * the team screen shows for it.
 */
import { sectionIcon, type SectionIcon } from "@/components/ui/section-icon";
import type { PlatformPermissionCode } from "@/config/platform-permission-labels";

type PlatformStaffNavEntry = {
  id: string;
  label: string;
  icon: SectionIcon;
  /** Appended to /platform/staff/dashboard — empty string is the home entry. */
  segment: string;
  /** Server permission required to show the entry; null means always visible. */
  permission: PlatformPermissionCode | null;
  /** Another job done on the same screen: whoever holds only it opens the screen too (ق-498). */
  orPermission?: PlatformPermissionCode;
  status: "implemented";
};

export const platformStaffDashboardBase = "/platform/staff/dashboard";

/**
 * One platform, no tenant boundary — so unlike staffNavEntries there is no slug
 * to thread and the base is a constant. Filtering stays presentation only;
 * requirePlatformActor refuses on the server either way.
 */
export const platformStaffNavEntries: PlatformStaffNavEntry[] = [
  {
    id: "home",
    label: "الرئيسية",
    icon: sectionIcon("house"),
    segment: "",
    permission: null,
    status: "implemented",
  },
  // ق-170: `overview.view` is granted to all three roles and had no screen —
  // the home page showed the permission as a chip and nothing behind it.
  {
    id: "overview",
    label: "نبض الأعمال",
    icon: sectionIcon("chart-bar"),
    segment: "overview",
    permission: "overview.view",
    status: "implemented",
  },
  {
    id: "registrations",
    label: "طلبات التسجيل",
    icon: sectionIcon("user-plus"),
    segment: "registrations",
    permission: "registrations.approve",
    status: "implemented",
  },
  {
    id: "merchants",
    label: "التجار",
    icon: sectionIcon("users-three"),
    segment: "merchants",
    permission: "merchants.manage",
    status: "implemented",
  },
  {
    id: "stores",
    label: "المتاجر",
    icon: sectionIcon("storefront"),
    segment: "stores",
    permission: "merchants.manage",
    status: "implemented",
  },
  // Messaging ر-ب: one screen, two doors — the desk and notices, and the moderators' queue.
  {
    id: "messages",
    label: "رسائل التجّار",
    icon: sectionIcon("chat-circle-dots"),
    segment: "messages",
    permission: "merchants.message",
    status: "implemented",
  },
  {
    id: "moderation",
    label: "البلاغات والتصعيد",
    icon: sectionIcon("warning-octagon"),
    segment: "moderation",
    permission: "messages.moderate",
    status: "implemented",
  },
  {
    id: "orders",
    label: "الطلبات",
    icon: sectionIcon("receipt"),
    segment: "orders",
    permission: "orders.oversee",
    status: "implemented",
  },
  {
    id: "plans",
    label: "الباقات",
    icon: sectionIcon("stack"),
    segment: "plans",
    permission: "plans.manage",
    status: "implemented",
  },
  {
    id: "subscriptions",
    label: "الاشتراكات",
    icon: sectionIcon("crown"),
    segment: "subscriptions",
    permission: "plans.manage",
    status: "implemented",
  },
  {
    id: "upgrade-requests",
    label: "طلبات الترقية",
    icon: sectionIcon("sparkle"),
    segment: "upgrade-requests",
    permission: "plans.manage",
    status: "implemented",
  },
  {
    id: "finance",
    label: "المالية",
    icon: sectionIcon("wallet"),
    segment: "finance",
    permission: "finance.view",
    status: "implemented",
  },
  // ق-170: both were grantable from the team screen — «إدارة هوية المنصة»,
  // «سجل التدقيق» — and the routes answered 200 to the supervisor. The links
  // simply did not exist, so a granted permission did nothing.
  {
    id: "brand",
    label: "الهوية البصرية",
    icon: sectionIcon("palette"),
    segment: "brand",
    permission: "brand.manage",
    status: "implemented",
  },
  // ر-ج (ق-265): the platform team's room and one-to-one lines — every member, no permission.
  {
    id: "team-messages",
    label: "رسائل الفريق",
    icon: sectionIcon("chat-circle-dots"),
    segment: "team-messages",
    permission: null,
    status: "implemented",
  },
  {
    id: "audit",
    label: "سجلّ الحركات",
    icon: sectionIcon("clock-counter-clockwise"),
    segment: "audit",
    permission: "audit.view",
    status: "implemented",
  },
  // ق-249 (المرحلة 29): the control room. Each of the two jobs opens the parts that are its own.
  {
    id: "services",
    label: "الخدمات والإتاحة",
    icon: sectionIcon("power"),
    segment: "services",
    permission: "services.manage",
    orPermission: "availability.manage",
    status: "implemented",
  },
  {
    id: "security",
    label: "الأمان",
    icon: sectionIcon("lock-key"),
    segment: "account/security",
    permission: null,
    status: "implemented",
  },
  {
    id: "sessions-devices",
    label: "الجلسات والأجهزة",
    icon: sectionIcon("devices"),
    segment: "account/sessions-devices",
    permission: null,
    status: "implemented",
  },
];

export function platformStaffEntryPath(entry: PlatformStaffNavEntry): string {
  return entry.segment
    ? `${platformStaffDashboardBase}/${entry.segment}`
    : platformStaffDashboardBase;
}

/** Presentation-only filter: the server already refuses unauthorized requests with 403. */
export function visiblePlatformStaffEntries(
  permissions: readonly string[]
): PlatformStaffNavEntry[] {
  const held = (code?: PlatformPermissionCode) => Boolean(code && permissions.includes(code));
  return platformStaffNavEntries.filter(
    (entry) => entry.permission === null || held(entry.permission) || held(entry.orPermission)
  );
}
