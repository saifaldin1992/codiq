/**
 * Design reminder — codiq phase 3: calm Samsung One UI surfaces, RTL-first hierarchy,
 * merchant-only navigation, one open primary accordion.
 */
import "@/i18n/for-merchant"; // first: its words
import type { OrderListPreset } from "@/lib/order-list-preset";
import { Suspense, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { DashboardFrame, DashboardGate } from "@/components/dashboard-shell/frame";
import { HelpBeside } from "@/components/help/help-beside";
import { helpId } from "@/components/help/help-of";
import { MerchantMenu } from "@/components/merchant-shell/menu";
import { PageBoundary } from "@/components/ErrorBoundary";
import { merchantScreenFor, ORDER_SCREENS } from "@/dashboard/merchant-screens";
import { dashboardPage, tabsAt } from "@/dashboard/menu-places";
import { MissingPage } from "@/components/dashboard-shell/missing-page";
import { PageHead } from "@/components/dashboard-shell/page-head";
import { PhoneBar } from "@/components/dashboard-shell/phone-bar";
import { ViewTabs } from "@/components/dashboard-shell/view-tabs";
import { MerchantHome } from "@/components/MerchantHome";
import {
  MerchantCommandPalette,
  useMerchantCommandPalette,
} from "@/components/MerchantCommandPalette";
import { MerchantStoreSwitcher } from "@/components/MerchantStoreSwitcher";
import { MerchantAvailabilityBanner } from "@/components/MerchantAvailabilityBanner";
import { merchantMoved, merchantRoadmap } from "@/config/merchant-coming";
import { merchantHome, merchantMenu, merchantTill } from "@/config/merchant-nav";
import { QuickAddBar } from "@/components/merchant-shell/quick-add";
import { SearchButton } from "@/components/merchant-shell/search-button";
import { useStoreMenu } from "@/components/merchant-shell/store-menu";
import { MerchantTopActions } from "@/components/merchant-shell/top-actions";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { useStoreAttention } from "@/lib/store-attention";
import { sectionIcon } from "@/components/ui/section-icon";
import { useMerchantApp } from "@/lib/merchant-push";
import { useMerchantGate } from "@/components/merchant-shell/use-gate";
import { AllSections, OrderWorkspace } from "@/dashboard/shell-panels";

/** The page's address without its store, and today's address of a page that moved. */
function canonicalMerchantDashboardPath(location: string) {
  const scoped = location.match(/^\/merchant\/stores\/[^/]+\/dashboard(?:\/(.*))?\/?$/);
  const plain = scoped ? (scoped[1] ? `/merchant/dashboard/${scoped[1]}` : merchantHome) : location;
  return merchantMoved[plain] ?? plain;
}

function merchantPathForStore(path: string, storeSlug?: string) {
  if (!storeSlug || !path.startsWith(merchantHome)) return path;
  const store = `/merchant/stores/${storeSlug}`;
  if (path === merchantTill) return `${store}/till`;
  return `${store}/dashboard${path.slice(merchantHome.length)}`;
}

const HEAD_LIGHT = {
  backgroundImage:
    "radial-gradient(circle at 92% 28%, color-mix(in srgb, var(--codiq-accent-fill) 12%, transparent), transparent 27%)",
};
const HOME = sectionIcon("house");
const SECTIONS = [...merchantMenu.groups, merchantMenu.aside];
const iconOf = (id: string) => SECTIONS.find((group) => group.id === id)?.icon ?? HOME;
function detailOf(page: { id: string; missing: boolean }, address: string) {
  if (page.missing) return t("notFound.body");
  if (address === merchantRoadmap) return t("shell.comingBody");
  return t(`merchantHint.${page.id}` as MessageKey);
}
/** ق-407: the bar at the foot of the phone, with the add button in its middle. */
const BAR = [
  { word: "menu.home", icon: HOME, path: merchantHome, group: "home" },
  { word: "menu.orders", icon: iconOf("orders"), path: `${merchantHome}/orders`, group: "orders" },
  {
    word: "menu.products",
    icon: iconOf("products"),
    path: `${merchantHome}/products`,
    group: "products",
  },
] as const;

export default function MerchantDashboard() {
  const [location, navigate] = useLocation();
  const open = useMerchantGate(location, navigate);
  useMerchantApp(open);
  // MD-1: the unified search palette lives at the shell level so Ctrl/⌘+K works
  // on every merchant page, whichever layout branch renders below.
  const { open: searchOpen, setOpen: setSearchOpen } = useMerchantCommandPalette();
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const resolvedLocation = useMemo(() => canonicalMerchantDashboardPath(location), [location]);
  const storeSlug = useMemo(
    () => location.match(/^\/merchant\/stores\/([^/]+)\/dashboard/)?.[1],
    [location]
  );
  const attention = useStoreAttention(storeSlug, location); // ل-1: the top bar's counter
  const menu = useStoreMenu(storeSlug);
  const inThisStore = (path: string) => merchantPathForStore(path, storeSlug);
  const goTo = (path: string) => navigate(inThisStore(path));
  const orderRoute = resolvedLocation.match(
    /^\/merchant\/dashboard\/orders(?:\/([^/]+))?(?:\/history)?$/
  );
  const orderSegment = orderRoute?.[1];
  // Every old link still opens the orders with its own view (the chips carry it in-page).
  const orderFilters: Record<string, OrderListPreset> = {
    "": { title: t("menu.allOrders") },
    "action-needed": { title: t("menu.actionNeeded"), preset: "action-needed" },
    unconfirmed: { title: t("shell.attention.unconfirmed"), preset: "unconfirmed" },
    new: { title: "طلبات جديدة", status: "new" },
    processing: { title: "طلبات قيد المعالجة", status: "processing" },
    preparation: { title: "طلبات قيد التجهيز", status: "preparation" },
    "out-for-delivery": { title: "طلبات قيد التوصيل", status: "out_for_delivery" },
    completed: { title: "طلبات مكتملة", status: "completed" },
    cancelled: { title: "طلبات ملغاة", status: "cancelled" },
    rejected: { title: "طلبات مرفوضة", status: "rejected" },
    returned: { title: "طلبات مرتجعة", status: "returned" },
  };
  // A screen under /orders/ must be named here, or this branch reads its segment as an order id
  // (RI-1: «returns» was swallowed this way, and the CD-3 refund queue was unreachable). The
  // returned-status LIST is still one chip away inside the workspace.
  const orderMode =
    orderRoute && !ORDER_SCREENS.has(orderSegment ?? "")
      ? orderFilters[orderSegment ?? ""]
        ? { kind: "list" as const, ...orderFilters[orderSegment ?? ""] }
        : {
            kind: "detail" as const,
            orderId: orderSegment!,
            backPath: merchantPathForStore("/merchant/dashboard/orders", storeSlug),
          }
      : null;
  const page = dashboardPage(merchantMenu, resolvedLocation, orderMode);
  // ق-226: nothing of the merchant's chrome is drawn until the probe answers.
  if (!open) {
    return (
      <DashboardGate>
        <p className="text-sm font-semibold text-codiq-text-secondary">جارٍ التحقق من دخولك…</p>
      </DashboardGate>
    );
  }

  // P27-7: the demo banner is mounted once in the Router (App.tsx) so it also
  // covers the routes that have no shell; it must not be repeated per shell.
  return (
    <DashboardFrame
      widthClass="w-[328px]"
      menu={(close) => (
        <MerchantMenu
          menu={menu}
          attention={attention}
          location={resolvedLocation}
          go={goTo}
          leave={() => navigate("/merchant/login")}
          close={close}
          switcher={<MerchantStoreSwitcher activeStoreSlug={storeSlug} navigate={navigate} />}
        />
      )}
      actions={
        <>
          <MerchantTopActions
            counts={attention}
            go={goTo}
            onSections={() => setSectionsOpen(true)}
            help={{ open: helpOpen, onToggle: () => setHelpOpen((open) => !open) }}
          />
          <SearchButton onOpen={() => setSearchOpen(true)} />
        </>
      }
      foot={
        <PhoneBar
          places={BAR}
          here={page.id}
          go={goTo}
          onMore={() => setSectionsOpen(true)}
          add={<QuickAddBar go={goTo} />}
        />
      }
    >
      <MerchantCommandPalette
        storeSlug={storeSlug}
        open={searchOpen}
        onOpenChange={setSearchOpen}
        navigate={navigate}
      />
      {sectionsOpen ? (
        <Suspense>
          <AllSections groups={menu.groups} onClose={() => setSectionsOpen(false)} go={goTo} />
        </Suspense>
      ) : null}
      <HelpBeside
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        of={{ id: helpId(resolvedLocation, orderMode), page: page.label, storeSlug }}
      >
        <PageHead
          page={page}
          detail={detailOf(page, resolvedLocation)}
          icon={iconOf(page.id)}
          background={HEAD_LIGHT}
          whole={page.missing || resolvedLocation === merchantRoadmap}
        />
        {/* ق-250: what the platform has to tell him sits above every screen, and leaves by itself. */}
        <MerchantAvailabilityBanner storeSlug={storeSlug} />
        <PageBoundary className="mx-5 py-6 sm:mx-8 lg:mx-10 lg:py-7">
          <ViewTabs
            tabs={tabsAt(merchantMenu, resolvedLocation)}
            location={resolvedLocation}
            hrefOf={inThisStore}
            navigate={navigate}
          />
          {orderMode ? (
            <OrderWorkspace
              key={resolvedLocation}
              scope={{ kind: "merchant", storeSlug: storeSlug ?? "" }}
              mode={orderMode}
              navigate={navigate}
            />
          ) : resolvedLocation === merchantHome ? (
            <MerchantHome storeSlug={storeSlug} navigate={navigate} />
          ) : (
            (merchantScreenFor(resolvedLocation, { storeSlug, navigate }) ?? (
              <MissingPage goHome={() => goTo(merchantHome)} />
            ))
          )}
        </PageBoundary>
      </HelpBeside>
    </DashboardFrame>
  );
}
