/**
 * Design reminder — codiq phase 2 uses a calm One UI dashboard shell; this file only defines
 * navigation routes.
 */
import { Suspense, useEffect } from "react";
import { ToastHost } from "@/components/ui/toast-host";
import { ConfirmHost } from "@/components/ui/confirm-dialog";
import { RouteLoading } from "@/components/ui/skeleton";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import { DemoBanner, useDemoMode } from "./components/DemoBanner";
import { useLocation } from "wouter";
import { ConnectionBar } from "./components/ConnectionBar";
import { ScrollKeeper } from "./components/ScrollKeeper";
import { useRetries } from "./lib/connection";
import { useDocumentTitle } from "@/lib/document-title";
import { lazyPage } from "./lib/lazy-page";
import { exchange } from "./lib/net";
import { useStoreColours } from "./lib/store-colours";

/**
 * ق-137: «اريد الصفحة التعريفية تفتح بسرعة لا تتأخر بالتحميل». Only Home —
 * the page the world links to — stays in the entry chunk. Every other surface
 * (three dashboards, the till, the storefront cluster, the logins, demo entry)
 * loads on navigation. The landing must never pay for the dashboards, and the
 * split is guarded by perf-budget.guard.mjs so it cannot silently regress.
 *
 * Two rules keep the browser suites honest:
 * - Home is EAGER, so «/» never suspends and the fallback never flashes there.
 * - The fallback waits 300 ms before it shows (RouteLoading): a lazy chunk on a local or
 *   same-region connection resolves faster than that, and a slow phone sees the shape.
 */
const MerchantDashboard = lazyPage(() => import("./pages/MerchantDashboard"));
const OwnerDashboard = lazyPage(() => import("./pages/OwnerDashboard"));
const StaffDashboard = lazyPage(() => import("./pages/StaffDashboard"));
const PlatformStaffDashboard = lazyPage(() => import("./pages/PlatformStaffDashboard"));
const TillPage = lazyPage(() => import("./pages/TillPage"));
const TillDeskPage = lazyPage(() => import("./pages/till-desk/page"));
const DashboardLogin = lazyPage(() => import("./pages/DashboardLogin"));
const DemoEntryPage = lazyPage(() => import("./pages/DemoEntryPage"));
const UnsubscribePage = lazyPage(() => import("./pages/UnsubscribePage"));
const LegalPage = lazyPage(() => import("./pages/LegalPage"));
const StatusPage = lazyPage(() => import("./pages/StatusPage"));
/* PR-1: lazy like every other non-landing surface — ق-137's budget is measured
   on the entry chunk, and account recovery must not be paid for by the
   marketing page every visitor loads. */
const PasswordResetRequest = lazyPage(() => import("./pages/PasswordResetRequest"));
const PasswordResetConsume = lazyPage(() => import("./pages/PasswordResetConsume"));
const ConfirmEmailChange = lazyPage(() => import("./pages/ConfirmEmailChange"));
const PricesPage = lazyPage(() => import("./pages/PricesPage"));
const SignupPage = lazyPage(() => import("./pages/SignupPage"));
const SignupReadyPage = lazyPage(() => import("./pages/SignupReadyPage"));
const StorefrontWrapper = lazyPage(() => import("./pages/StorefrontWrapper"));
/* Marketplace (docs/history/MARKETPLACE_PLAN.md): the shopper app, its own chunk. */
const MarketApp = lazyPage(() => import("./market/MarketApp"));
// ق-545: the server marks its page while the market is hidden from this visitor.
const marketHidden = document.documentElement.dataset.market === "hidden";

/**
 * Phase 17: a store subdomain or custom domain lands directly in its storefront.
 * The server resolves Host → store; app hosts (localhost, *.workers.dev) skip
 * the lookup. `?codiq_host=` forces a host for browser-test coverage.
 */
function useHostStorefrontRedirect() {
  const [location, navigate] = useLocation();
  useEffect(() => {
    if (location !== "/") return;
    const forced = new URLSearchParams(window.location.search).get("codiq_host");
    const hostname = forced ?? window.location.hostname;
    if (
      !forced &&
      (hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".workers.dev"))
    )
      return;
    const url = `/api/public/store-for-host?host=${encodeURIComponent(hostname)}`;
    exchange<{ slug?: string } | null>(url)
      .then(({ ok, payload }) => {
        if (ok && payload?.slug)
          navigate(`/store/${encodeURIComponent(payload.slug)}`, { replace: true });
      })
      .catch(() => undefined);
  }, [location, navigate]);
}

/**
 * P27-7: the owner surface is 404'd by the server in the demo environment
 * (demoBlockedSurfaceGuard). This mirrors that in the SPA so a prospect who types
 * /platform/login does not even meet an owner login form — the demo must not
 * advertise that an owner area exists. It is a complement to the server rule, never
 * the rule itself: every request behind these screens is refused server-side anyway.
 */
function HiddenInDemo({ children }: { children: React.ReactNode }) {
  const demo = useDemoMode();
  if (demo === null) return null; // unknown yet: show nothing rather than flash the owner screen
  return demo ? <NotFound /> : <>{children}</>;
}

function Router() {
  useHostStorefrontRedirect();
  useDocumentTitle();
  useStoreColours();
  const retries = useRetries();
  return (
    <>
      {/* P27-7: the demo banner is mounted ONCE, above the route table, so EVERY
        route carries it — including the ones that have no shell of their own:
        `/` (the public marketing page a prospect reaches by trimming the demo
        link), the three login pages, `/demo`, and NotFound. It used to be
        mounted inside the merchant, staff and storefront shells only, which
        left the marketing page — the page with the self-registration form on
        it — looking exactly like production. Renders null outside the demo
        environment, so this is a no-op in staging and production. */}
      <DemoBanner />
      <Suspense fallback={<RouteLoading />}>
        <Switch key={retries}>
          <Route path={"/"} component={Home} />
          {/* PG-3: reached from a link in an email — no session, and never inside a store shell. */}
          <Route path={"/unsubscribe/:token"} component={UnsubscribePage} />
          <Route path={"/legal/:slug"} component={LegalPage} />
          <Route path={"/status"} component={StatusPage} />
          <Route path={"/pricing"} component={PricesPage} />
          <Route path={"/signup"} component={SignupPage} />
          <Route path={"/signup/ready/:storeSlug"} component={SignupReadyPage} />
          {/* PR-1 «استعادة كلمة السر». Four mount points, two components.
          The reset pages are session-less by nature — a person who cannot sign
          in must not meet a screen that assumes he did — so they sit outside
          every shell, exactly like /unsubscribe above.
          The storefront pair is NOT routed through StorefrontWrapper for the
          same reason, and the slug in its path is what binds a shopper's
          request to the store he actually has an account at: `customers` is
          UNIQUE(store_id, email), so the same address is a different person at
          a different shop. */}
          <Route path={"/forgot-password"} component={PasswordResetRequest} />
          <Route path={"/reset-password"} component={PasswordResetConsume} />
          <Route path={"/confirm-email-change"} component={ConfirmEmailChange} />
          <Route
            path={"/store/:storeSlug/account/forgot-password"}
            component={PasswordResetRequest}
          />
          <Route
            path={"/store/:storeSlug/account/reset-password"}
            component={PasswordResetConsume}
          />
          {/* P27-7: the guest-entry link the owner sends to prospects. Inert outside
          the demo environment — the server never registers /api/public/demo-login there. */}
          <Route path={"/demo"} component={DemoEntryPage} />
          <Route path={"/platform/login"}>
            {() => (
              <HiddenInDemo>
                <DashboardLogin kind="platform" />
              </HiddenInDemo>
            )}
          </Route>
          {/* المرحلة 19-ب: the platform-staff door hides in the demo exactly like the
          owner's — the demo must not advertise that a platform area exists. */}
          <Route path={"/platform/staff/login"}>
            {() => (
              <HiddenInDemo>
                <DashboardLogin kind="platformStaff" />
              </HiddenInDemo>
            )}
          </Route>
          <Route path={"/platform/staff/dashboard/:section/:subsection"}>
            {() => (
              <HiddenInDemo>
                <PlatformStaffDashboard />
              </HiddenInDemo>
            )}
          </Route>
          <Route path={"/platform/staff/dashboard/:section"}>
            {() => (
              <HiddenInDemo>
                <PlatformStaffDashboard />
              </HiddenInDemo>
            )}
          </Route>
          <Route path={"/platform/staff/dashboard"}>
            {() => (
              <HiddenInDemo>
                <PlatformStaffDashboard />
              </HiddenInDemo>
            )}
          </Route>
          <Route path={"/merchant/login"}>{() => <DashboardLogin kind="merchant" />}</Route>
          <Route path={"/staff/login"}>{() => <DashboardLogin kind="staff" />}</Route>
          {/* ق-132: the till is a FULL-SCREEN counter surface, deliberately outside
          the dashboard shell — a cashier with a queue does not navigate. */}
          <Route path={"/merchant/stores/:storeSlug/till"} component={TillPage} />
          <Route path={"/merchant/stores/:storeSlug/till/:desk"} component={TillDeskPage} />
          <Route
            path={"/staff/stores/:storeSlug/dashboard/:section/:subsection"}
            component={StaffDashboard}
          />
          <Route path={"/staff/stores/:storeSlug/dashboard/:section"} component={StaffDashboard} />
          <Route path={"/staff/stores/:storeSlug/dashboard"} component={StaffDashboard} />
          <Route
            path={"/merchant/stores/:storeSlug/dashboard/:section/:subsection/:detail"}
            component={MerchantDashboard}
          />
          <Route
            path={"/merchant/stores/:storeSlug/dashboard/:section/:subsection"}
            component={MerchantDashboard}
          />
          <Route
            path={"/merchant/stores/:storeSlug/dashboard/:section"}
            component={MerchantDashboard}
          />
          <Route path={"/merchant/stores/:storeSlug/dashboard"} component={MerchantDashboard} />
          <Route
            path={"/merchant/dashboard/:section/:subsection/:detail"}
            component={MerchantDashboard}
          />
          <Route path={"/merchant/dashboard/:section/:subsection"} component={MerchantDashboard} />
          <Route path={"/merchant/dashboard/:section"} component={MerchantDashboard} />
          <Route path={"/merchant/dashboard"} component={MerchantDashboard} />
          <Route path={"/store/:storeSlug/account/orders/:orderId"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/account/orders"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/account/wishlist"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/account/returns"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/account/addresses"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/account/preferences"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/account/messages"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/account/register"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/account/login"} component={StorefrontWrapper} />
          {/* ق-203: the catalog grid moved off the front page; categories and the written policies
             have pages of their own. */}
          <Route path={"/store/:storeSlug/products"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/categories/:categoryId"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/collections/:id"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/policies/:kind"} component={StorefrontWrapper} />
          {/* ق-211: the pages the merchant wrote himself, linked from «روابط مهمة». */}
          <Route path={"/store/:storeSlug/pages/:pageSlug"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/products/:productId"} component={StorefrontWrapper} />
          {/* ideas study: a bundle's own page, the link a merchant puts in an ad. */}
          <Route path={"/store/:storeSlug/bundles/:bundleId"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/preview/:token"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/cart"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/checkout"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/track"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/number"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/help"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug/privacy"} component={StorefrontWrapper} />
          <Route path={"/store/:storeSlug"} component={StorefrontWrapper} />
          <Route path={"/platform/dashboard/:section/:subsection/:detail"}>
            {() => (
              <HiddenInDemo>
                <OwnerDashboard />
              </HiddenInDemo>
            )}
          </Route>
          <Route path={"/platform/dashboard/:section/:subsection"}>
            {() => (
              <HiddenInDemo>
                <OwnerDashboard />
              </HiddenInDemo>
            )}
          </Route>
          <Route path={"/platform/dashboard/:section"}>
            {() => (
              <HiddenInDemo>
                <OwnerDashboard />
              </HiddenInDemo>
            )}
          </Route>
          <Route path={"/platform/dashboard"}>
            {() => (
              <HiddenInDemo>
                <OwnerDashboard />
              </HiddenInDemo>
            )}
          </Route>
          {marketHidden ? null : <Route path={"/market"} nest component={MarketApp} />}
          <Route path={"/404"} component={NotFound} />
          {/* Final fallback route */}
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastHost />
        <ConfirmHost />
        <ConnectionBar />
        <ScrollKeeper />
        <Router />
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
