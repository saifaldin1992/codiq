/**
 * THE MERCHANT DASHBOARD'S SCREENS — path → screen, in one table.
 *
 * This replaces a single nested ternary (31 paths, one 6,500-character line) in
 * MerchantDashboard.tsx. To add a screen: add its entry here and its menu item in
 * `config/navigation.ts`. Nothing in MerchantDashboard.tsx changes.
 *
 * Generated from the previous ternary branch by branch, so every path renders
 * exactly what it rendered before. A path listed twice («A || B») maps both keys
 * to the same screen.
 */
import type { ReactNode } from "react";
import { sectionIcon } from "@/components/ui/section-icon";
import { isSettingsPath, SettingsTabs } from "@/components/merchant-shell/settings-tabs";
import { PlanGate } from "@/components/plans/PlanGate";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";
import {
  AbandonedCartsPanel,
  AccountSecurityPanel,
  ApiKeysPanel,
  CouponsManager,
  CustomerReliabilityPanel,
  CustomersDirectory,
  DeliveryCenter,
  DeliveryRatesManager,
  DeliveryStagesCard,
  DomainPanel,
  IdentityCard,
  InvoiceCustomizer,
  LateDaysCard,
  LoyaltySettingsCard,
  ManualCustomerForm,
  ManualOrderForm,
  MarketCatalogPanel,
  MarketDealsPanel,
  MarketProfilePanel,
  MarketReelsPanel,
  MarketingIntegrationsPanel,
  MerchantAnalytics,
  MerchantCodiqMessages,
  MerchantConfigPanel,
  MerchantFinancePanel,
  MerchantMonthlyReport,
  MerchantPaymentsPanel,
  MerchantServicesPanel,
  MerchantTeamPanel,
  MerchantTotpCard,
  NotificationCenter,
  PosDevicesPanel,
  PushBroadcastPanel,
  ReturnsQueue,
  ReviewModeration,
  StockForecastPanel,
  StoreBrandsManager,
  StoreBundlesManager,
  StoreCollectionsPanel,
  StoreCouriersCard,
  StoreMessagesWorkspace,
  StoreTeamManager,
  StorefrontSettingsPanel,
  StoresManager,
  SubscriptionPanel,
  SupportTicketsWorkspace,
  TeamMessages,
  TrashBin,
  WebhooksPanel,
} from "./merchant-panels";

type MerchantScreenContext = {
  storeSlug: string | undefined;
  navigate: (path: string) => void;
};
type MerchantScreen = (context: MerchantScreenContext) => ReactNode;

/**
 * A screen that reads one store, opened by its unscoped path: it says so instead of calling
 * `/api/merchant/stores//…` and showing «not found» (M-06: no default store is guessed).
 */
const inStore =
  (screen: MerchantScreen): MerchantScreen =>
  (context) =>
    context.storeSlug ? (
      screen(context)
    ) : (
      <Notice tone="danger" className="max-w-[760px]">
        اختر متجراً من «متاجري» لفتح هذه الشاشة؛ فهي تقرأ بيانات متجر واحد.
      </Notice>
    );

/** The screens under /orders/ — any other segment there is an order id (screens:guard). */
export const ORDER_SCREENS = new Set([
  "manual",
  "delivery",
  "settlements",
  "reports",
  "returns",
  "support-tickets",
  "messages",
  "codiq",
  "team",
]);

const MERCHANT_SCREENS: Readonly<Record<string, MerchantScreen>> = {
  "/merchant/dashboard/settings/storefront": ({ storeSlug }) => (
    <StorefrontSettingsPanel storeSlug={storeSlug} />
  ),
  "/merchant/dashboard/settings/collections": ({ storeSlug }) => (
    <StoreCollectionsPanel storeSlug={storeSlug} />
  ),
  "/merchant/dashboard/stores": ({ storeSlug, navigate }) => (
    <StoresManager mode="list" storeSlug={storeSlug} navigate={navigate} />
  ),
  "/merchant/dashboard/stores/create": ({ storeSlug, navigate }) => (
    <StoresManager mode="create" storeSlug={storeSlug} navigate={navigate} />
  ),
  "/merchant/dashboard/settings/config": ({ storeSlug }) => (
    <MerchantConfigPanel storeSlug={storeSlug} />
  ),
  "/merchant/dashboard/settings/services": ({ storeSlug }) => (
    <MerchantServicesPanel storeSlug={storeSlug} />
  ),
  "/merchant/dashboard/stores/manage": ({ storeSlug, navigate }) => (
    <StoresManager mode="manage" storeSlug={storeSlug} navigate={navigate} />
  ),
  "/merchant/dashboard/settings/store": ({ storeSlug, navigate }) => (
    <StoresManager mode="manage" storeSlug={storeSlug} navigate={navigate} />
  ),
  "/merchant/dashboard/stores/team": ({ storeSlug }) => <StoreTeamManager storeSlug={storeSlug} />,
  "/merchant/dashboard/account/team": () => <MerchantTeamPanel />,
  "/merchant/dashboard/customers": ({ storeSlug }) => <CustomersDirectory storeSlug={storeSlug} />,
  "/merchant/dashboard/customers/abandoned-carts": ({ storeSlug }) => (
    <AbandonedCartsPanel storeSlug={storeSlug} />
  ),
  "/merchant/dashboard/orders/reports": ({ storeSlug }) => (
    <MerchantAnalytics storeSlug={storeSlug} />
  ),
  "/merchant/dashboard/marketing/reports": inStore(({ storeSlug }) => (
    <MerchantAnalytics storeSlug={storeSlug} showCoupons />
  )),
  "/merchant/dashboard/products/forecast": inStore(({ storeSlug }) => (
    <StockForecastPanel storeSlug={storeSlug ?? ""} />
  )),
  "/merchant/dashboard/marketing/monthly": inStore(({ storeSlug }) => (
    <MerchantMonthlyReport storeSlug={storeSlug ?? ""} />
  )),
  "/merchant/dashboard/orders/manual": inStore(({ storeSlug, navigate }) => (
    <ManualOrderForm storeSlug={storeSlug ?? ""} navigate={navigate} />
  )),
  "/merchant/dashboard/orders/returns": inStore(({ storeSlug }) => (
    <ReturnsQueue storeSlug={storeSlug ?? ""} />
  )),
  "/merchant/dashboard/orders/support-tickets": inStore(({ storeSlug }) => (
    <SupportTicketsWorkspace kind="store" storeSlug={storeSlug} />
  )),
  "/merchant/dashboard/orders/messages": inStore(({ storeSlug }) => (
    <StoreMessagesWorkspace storeSlug={storeSlug ?? ""} />
  )),
  "/merchant/dashboard/orders/codiq": inStore(({ storeSlug }) => (
    <MerchantCodiqMessages storeSlug={storeSlug ?? ""} />
  )),
  "/merchant/dashboard/orders/team": inStore(({ storeSlug }) => (
    <TeamMessages team="store" storeSlug={storeSlug ?? ""} />
  )),
  "/merchant/dashboard/products/reviews": inStore(({ storeSlug }) => (
    <ReviewModeration storeSlug={storeSlug ?? ""} />
  )),
  "/merchant/dashboard/marketing/coupons": ({ storeSlug }) => (
    <CouponsManager storeSlug={storeSlug} />
  ),
  "/merchant/dashboard/settings/payments": ({ storeSlug }) => (
    <MerchantPaymentsPanel storeSlug={storeSlug} />
  ),
  "/merchant/dashboard/settings/integrations": ({ storeSlug }) => (
    <PlanGate storeSlug={storeSlug} feature="integrations">
      <MarketingIntegrationsPanel storeSlug={storeSlug} />
    </PlanGate>
  ),
  "/merchant/dashboard/settings/notifications": ({ storeSlug }) => (
    <NotificationCenter storeSlug={storeSlug} />
  ),
  "/merchant/dashboard/account/notifications": ({ storeSlug }) => (
    <NotificationCenter storeSlug={storeSlug} />
  ),
  "/merchant/dashboard/settings/shipping": ({ storeSlug }) => (
    <>
      <DeliveryRatesManager storeSlug={storeSlug} />
      {storeSlug ? <DeliveryStagesCard storeSlug={storeSlug} /> : null}
      {storeSlug ? <StoreCouriersCard storeSlug={storeSlug} /> : null}
      {storeSlug ? <LateDaysCard storeSlug={storeSlug} /> : null}
    </>
  ),
  "/merchant/dashboard/orders/delivery": ({ storeSlug }) => (
    <DeliveryCenter storeSlug={storeSlug} />
  ),
  "/merchant/dashboard/settings/loyalty": ({ storeSlug }) => (
    <LoyaltySettingsCard storeSlug={storeSlug} />
  ),
  // ل-6: identity verification is the condition for staying in the market, so it sits on top.
  "/merchant/dashboard/settings/market": ({ storeSlug }) => (
    <div className="max-w-[860px] space-y-5">
      {storeSlug ? <IdentityCard storeSlug={storeSlug} /> : null}
      <MarketProfilePanel storeSlug={storeSlug} />
    </div>
  ),
  "/merchant/dashboard/products/market": inStore(({ storeSlug }) => (
    <MarketCatalogPanel storeSlug={storeSlug} />
  )),
  "/merchant/dashboard/products/market-deals": inStore(({ storeSlug }) => (
    <MarketDealsPanel storeSlug={storeSlug} />
  )),
  "/merchant/dashboard/products/market-reels": inStore(({ storeSlug }) => (
    <MarketReelsPanel storeSlug={storeSlug} />
  )),
  // ك-3: the store's brands; products go under one from their own card.
  "/merchant/dashboard/products/brands": inStore(({ storeSlug }) => (
    <StoreBrandsManager storeSlug={storeSlug ?? ""} />
  )),
  // م-4: several products for one price, behind one link.
  "/merchant/dashboard/products/bundles": inStore(({ storeSlug }) => (
    <PlanGate storeSlug={storeSlug} feature="bundles">
      <StoreBundlesManager storeSlug={storeSlug ?? ""} />
    </PlanGate>
  )),
  "/merchant/dashboard/settings/invoice": inStore(({ storeSlug }) => (
    <InvoiceCustomizer storeSlug={storeSlug ?? ""} />
  )),
  "/merchant/dashboard/settings/pos": ({ storeSlug }) => <PosDevicesPanel storeSlug={storeSlug} />,
  "/merchant/dashboard/marketing/push": ({ storeSlug }) => (
    <PushBroadcastPanel storeSlug={storeSlug} />
  ),
  // ق-365: its own menu; the top plan opens it.
  "/merchant/dashboard/reliability": inStore(({ storeSlug }) => (
    <PlanGate storeSlug={storeSlug} feature="customer_reliability">
      <CustomerReliabilityPanel storeSlug={storeSlug ?? ""} />
    </PlanGate>
  )),
  "/merchant/dashboard/settings/api-keys": ({ storeSlug }) => (
    <PlanGate storeSlug={storeSlug} feature="api_keys" keepRemoval>
      <ApiKeysPanel storeSlug={storeSlug} />
    </PlanGate>
  ),
  "/merchant/dashboard/settings/webhooks": ({ storeSlug }) => (
    <PlanGate storeSlug={storeSlug} feature="webhooks" keepRemoval>
      <WebhooksPanel storeSlug={storeSlug} />
    </PlanGate>
  ),
  "/merchant/dashboard/settings/domain": ({ storeSlug }) => <DomainPanel storeSlug={storeSlug} />,
  "/merchant/dashboard/settings/trash": ({ storeSlug }) => <TrashBin storeSlug={storeSlug} />,
  "/merchant/dashboard/settings/subscription": () => <SubscriptionPanel />,
  "/merchant/dashboard/orders/settlements": ({ storeSlug }) => (
    <MerchantFinancePanel storeSlug={storeSlug} />
  ),
  // ح-1: the password, then the optional second factor.
  "/merchant/dashboard/account/security": () => (
    <div className="space-y-5">
      <AccountSecurityPanel view="password" />
      <MerchantTotpCard />
    </div>
  ),
  "/merchant/dashboard/account/sessions-devices": () => <AccountSecurityPanel view="sessions" />,
  "/merchant/dashboard/customers/add": ({ storeSlug }) => (
    <Card look="xl" className="max-w-[760px]">
      <p className="mb-2 text-xs font-bold tracking-wide text-codiq-accent">
        إضافة يدوية مقيدة بالمتجر
      </p>
      <h2 className="mb-5 text-xl font-bold text-codiq-text">إضافة عميل إلى المتجر الحالي</h2>
      <ManualCustomerForm storeSlug={storeSlug} />
    </Card>
  ),
};

/** The screen for a canonical dashboard path, or null when the path has no screen of its own. */
export function merchantScreenFor(path: string, context: MerchantScreenContext): ReactNode | null {
  const screen = MERCHANT_SCREENS[path];
  if (!screen) return null;
  if (!isSettingsPath(path)) return screen(context);
  // ل-4: a settings screen sits under the tab row of all the settings screens.
  return (
    <>
      <SettingsTabs path={path} storeSlug={context.storeSlug} navigate={context.navigate} />
      {screen(context)}
    </>
  );
}

/**
 * The page header for the «الطلبات» menu group. The three message screens sit in that
 * group but are conversations, not order handling, so each says what it is.
 */
const MESSAGE_PAGES: Record<string, string> = {
  "رسائل الزبائن": "محادثات زبائن هذا المتجر: ردّ عليها، وأنهِها، واقرأ تقييمهم لها.",
  "رسائل Codiq": "خيط متجرك مع فريق Codiq، وما يبثّه الفريق إلى التجّار.",
  "رسائل الفريق": "غرفة فريق المتجر، ورسائلك الفرديّة مع كلّ زميل.",
};
const MESSAGES = sectionIcon("chat-circle-dots");
const ORDERS = sectionIcon("receipt");
export function orderGroupPresentation(label: string) {
  const messages = MESSAGE_PAGES[label];
  if (messages) return { icon: MESSAGES, eyebrow: "الرسائل", detail: messages };
  return {
    icon: ORDERS,
    eyebrow: "سير الطلبات",
    detail: "طلبات متجرك من وصولها حتى التسليم، وكلّ خطوة منها محفوظة بوقتها.",
  };
}
