/**
 * Design reminder — codiq phase 2: calm Samsung One UI surfaces, RTL-first hierarchy,
 * one open primary accordion section.
 */
import "@/i18n/for-owner"; // first: its words
import type { OrderListPreset } from "@/lib/order-list-preset";
import { Suspense, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { DashboardFrame, DashboardGate, MenuHead } from "@/components/dashboard-shell/frame";
import { MenuLeave } from "@/components/dashboard-shell/menu-leave";
import { NavGroups } from "@/components/dashboard-shell/nav-groups";
import { MenuIdentity } from "@/components/dashboard-shell/staff-parts";
import { MissingPage } from "@/components/dashboard-shell/missing-page";
import { PageHead } from "@/components/dashboard-shell/page-head";
import { PhoneBar } from "@/components/dashboard-shell/phone-bar";
import { ViewTabs } from "@/components/dashboard-shell/view-tabs";
import { dashboardPage, tabsAt } from "@/dashboard/menu-places";
import { PageBoundary } from "@/components/ErrorBoundary";
import { ownerHome, ownerMenu, ownerMoved, ownerRoadmap } from "@/config/owner-nav";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { signOut } from "@/lib/sign-out";
import { OwnerHome } from "@/components/OwnerHome";
import { OWNER_SCREENS } from "./owner-screens";
import { Card } from "@/components/ui/card";
import { sectionIcon } from "@/components/ui/section-icon";
import { exchange } from "@/lib/net";
import {
  AccountSecurityPanel,
  AllSections,
  ManualMerchantForm,
  MerchantsDirectory,
  OrderWorkspace,
  OwnerEmailCard,
  OwnerTotpCard,
  PlatformSettingsPanel,
} from "@/dashboard/shell-panels";

const HOME = sectionIcon("house");
const iconOf = (id: string) => ownerMenu.groups.find((group) => group.id === id)?.icon ?? HOME;
function detailOf(page: { id: string; missing: boolean }, address: string) {
  if (page.missing) return t("notFound.body");
  if (address === ownerRoadmap) return t("shell.comingBody");
  return t(`ownerHint.${page.id}` as MessageKey);
}
/** ق-407: the bar at the foot of the phone. */
const BAR = [
  { word: "ownerMenu.home", icon: HOME, path: ownerHome, group: "home" },
  {
    word: "ownerMenu.barMerchants",
    icon: iconOf("merchants"),
    path: "/platform/dashboard/merchants",
    group: "merchants",
  },
  {
    word: "ownerMenu.messages",
    icon: iconOf("messages"),
    path: "/platform/dashboard/messages",
    group: "messages",
  },
  {
    word: "ownerMenu.barMonitoring",
    icon: iconOf("monitoring"),
    path: "/platform/dashboard/audit",
    group: "monitoring",
  },
] as const;

/** Opened for the merchants' money: their head is small on a phone. */
const MONEY_PAGES = new Set([
  "/platform/dashboard/commissions",
  "/platform/dashboard/settlements",
  "/platform/dashboard/subscriptions",
]);
const HEAD_LIGHT = {
  backgroundImage: "linear-gradient(110deg, var(--codiq-surface) 40%, var(--codiq-accent-soft))",
};

function OwnerMenu(props: {
  location: string;
  navigate: (path: string) => void;
  close: () => void;
}) {
  const { navigate, close } = props;
  async function logout() {
    await signOut();
    close();
    navigate("/platform/login");
  }
  return (
    <div className="flex h-full flex-col">
      <MenuHead caption={t("ownerMenu.caption")} />
      <NavGroups
        label={t("ownerMenu.label")}
        home={ownerMenu.home}
        groups={ownerMenu.groups}
        location={props.location}
        onNavigate={(path) => {
          navigate(path);
          close();
        }}
      />
      <MenuIdentity name={t("ownerMenu.name")} role={t("ownerMenu.role")} />
      <MenuLeave onLogout={() => void logout()} className="mx-3 mb-3" />
    </div>
  );
}

export default function OwnerDashboard() {
  const [address, navigate] = useLocation();
  const location = ownerMoved[address] ?? address;
  const [sectionsOpen, setSectionsOpen] = useState(false);
  // ق-171: this shell drew itself for ANYONE who typed the URL. Every screen's
  // own request was refused by the server, so nothing leaked — but a staff
  // member landed on the owner's chrome, and a signed-out visitor on an empty
  // dashboard instead of the login page. The staff shell has always probed its
  // session first; this is the same probe with the owner's own account route.
  // 401 → nobody is signed in; 403 → somebody else is (D-88: one cookie, five
  // identities — a merchant or a store employee as easily as staff), and the
  // only thing every one of them can do here is sign in as the owner.
  const [gate, setGate] = useState<"checking" | "open">("checking");
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // offline: null — the screens' own calls will say so in place
      const answer = await exchange("/api/platform/security/account", { background: true }).catch(
        () => null
      );
      if (cancelled) return;
      if (answer?.status === 401 || answer?.status === 403) return navigate("/platform/login");
      setGate("open");
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate]);
  const isManualMerchantPage = location === "/platform/dashboard/merchants/add";
  const orderRoute = location.match(/^\/platform\/dashboard\/orders(?:\/([^/]+))?(?:\/history)?$/);
  const orderSegment = orderRoute?.[1];
  // The removed status sub-menus keep their deep links: every old URL still
  // opens the orders workspace with its preset (the chips carry it in-page).
  const orderFilters: Record<string, OrderListPreset> = {
    "": { title: t("ownerMenu.allOrders") },
    "action-needed": { title: t("ownerMenu.actionNeeded"), preset: "action-needed" },
    processing: { title: "طلبات قيد المعالجة", status: "processing" },
    fulfillment: { title: "طلبات قيد التنفيذ", status: "preparation" },
    "out-for-delivery": { title: "طلبات قيد التوصيل", status: "out_for_delivery" },
    completed: { title: "طلبات مكتملة", status: "completed" },
    cancelled: { title: "طلبات ملغاة", status: "cancelled" },
    returned: { title: "طلبات مرتجعة", status: "returned" },
    returns: { title: "طلبات مرتجعة", status: "returned" },
  };
  const orderMode = orderRoute
    ? orderFilters[orderSegment ?? ""]
      ? { kind: "list" as const, ...orderFilters[orderSegment ?? ""] }
      : {
          kind: "detail" as const,
          orderId: orderSegment!,
          backPath: "/platform/dashboard/orders",
        }
    : null;
  const page = dashboardPage(ownerMenu, location, orderMode);
  const SimpleScreen = OWNER_SCREENS[location];

  if (gate === "checking") {
    return (
      <DashboardGate>
        <p className="text-sm font-semibold text-codiq-text-secondary">جارٍ التحقق من دخولك…</p>
      </DashboardGate>
    );
  }

  return (
    <DashboardFrame
      widthClass="w-[310px]"
      menu={(close) => <OwnerMenu location={location} navigate={navigate} close={close} />}
      actions={null}
      foot={
        <PhoneBar places={BAR} here={page.id} go={navigate} onMore={() => setSectionsOpen(true)} />
      }
    >
      {sectionsOpen ? (
        <Suspense>
          <AllSections
            groups={ownerMenu.groups}
            onClose={() => setSectionsOpen(false)}
            go={navigate}
          />
        </Suspense>
      ) : null}
      <PageHead
        page={page}
        detail={detailOf(page, location)}
        icon={iconOf(page.id)}
        background={HEAD_LIGHT}
        small={MONEY_PAGES.has(location)}
      />

      <PageBoundary className="mx-5 py-7 sm:mx-8 lg:mx-10 lg:py-8">
        {/* P27-11 (ق-99) — the logo panel is gone, and the space it took goes to
              CONTENT rather than to emptiness, which is the acceptance criterion.

              It was never only decoration: every real owner screen — the merchant
              directory, the finance centre, the plans manager — was rendering
              inside a 760px card with 255px of it spent on a logo, so each one had
              about 505px to work with. The merchant dashboard has never done this;
              its real screens render at full width and only its PLACEHOLDER keeps a
              card. The owner dashboard now matches it. */}
        <ViewTabs
          tabs={tabsAt(ownerMenu, location)}
          location={location}
          hrefOf={(path) => path}
          navigate={navigate}
        />
        {orderMode ? (
          <OrderWorkspace
            key={location}
            scope={{ kind: "platform" }}
            mode={orderMode}
            navigate={navigate}
          />
        ) : location === ownerHome ? (
          <OwnerHome navigate={navigate} />
        ) : SimpleScreen ? (
          <SimpleScreen />
        ) : location === "/platform/dashboard/merchants" ? (
          <MerchantsDirectory navigate={navigate} base="/platform/dashboard" />
        ) : location === "/platform/dashboard/platform-settings" ? (
          <PlatformSettingsPanel navigate={navigate} />
        ) : location === "/platform/dashboard/account/security" ? (
          /* PC-1, then PS-2: «الأمان» is the acts a man performs on his own
               identity, in one place. The password card is the 19-أ component,
               reused rather than rebuilt.

               THE SECOND FACTOR COMES FIRST, and PC-1's ordering note is
               superseded: the email and password cards are maintenance he may
               never need, while ق-124 owes an OUTSTANDING act on a fresh
               account — and its card was missing from this page entirely from
               19-أ until PS-2, which is how a mandatory factor stayed
               impossible to turn on. First position is the correction. */
          <div className="space-y-4">
            <OwnerTotpCard />
            <OwnerEmailCard />
            <AccountSecurityPanel view="password" />
          </div>
        ) : location === "/platform/dashboard/account/sessions-devices" ? (
          <AccountSecurityPanel view="sessions" />
        ) : isManualMerchantPage ? (
          <Card look="xl" className="max-w-[760px]">
            <p className="mb-2 text-xs font-bold tracking-wide text-codiq-accent">
              إضافة يدوية آمنة
            </p>
            <h2 className="mb-5 text-xl font-bold text-codiq-text">إنشاء تاجر نشط ومتجره الأول</h2>
            <ManualMerchantForm />
          </Card>
        ) : (
          <MissingPage goHome={() => navigate(ownerHome)} />
        )}
      </PageBoundary>
    </DashboardFrame>
  );
}
