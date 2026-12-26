/**
 * The customer-facing storefront cluster, split out of App.tsx so the «/»
 * landing chunk does not carry it. Everything a shopper needs — shell,
 * provider, and the storefront pages — enters the bundle only when a
 * /store/:slug route actually mounts (ق-137: the landing must open fast).
 *
 * ق-203: the bare `/store/:slug` is now the HOME page; the catalog grid moved
 * to `/products` (and answers `/categories/:id`), and the written policies
 * have pages. Every branch here has a <Route> in App.tsx — the
 * storefront-routes guard holds the two lists equal.
 */
import "@/i18n/for-storefront"; // first: its words
import { Suspense, type ReactNode } from "react";
import { lazyPage } from "@/lib/lazy-page";
import { useLocation, useParams } from "wouter";
import { RouteLoading } from "@/components/ui/skeleton";
import { StorefrontProvider, useStorefront } from "../components/StorefrontProvider";
import { StorefrontShell } from "../components/StorefrontShell";
import { FaceNotice } from "../components/storefront/face-notice";
import { StoreNotFound } from "./NotFound";
import StorefrontHomePage from "./StorefrontHomePage";
import StorefrontCatalogPage from "./StorefrontCatalogPage";
import StorefrontProductPage from "./StorefrontProductPage";
import { ErrorState } from "@/components/StorefrontStates";
import { t } from "@/i18n";
import { useWebManifest } from "@/lib/web-manifest";
// ق-339: pages a click reaches load on demand; home, catalog and product stay
// in the first wave because a shopper lands on them.
const CustomerReturnsPage = lazyPage(() => import("@/pages/CustomerReturnsPage"));
const CustomerAddressesPage = lazyPage(() => import("@/pages/CustomerAddressesPage"));
const CustomerPreferencesPage = lazyPage(() => import("@/pages/CustomerPreferencesPage"));
const CustomerWishlistPage = lazyPage(() => import("@/pages/CustomerWishlistPage"));
const CustomerMessagesPage = lazyPage(() => import("@/pages/CustomerMessagesPage"));
const StorefrontPreviewPage = lazyPage(() => import("./StorefrontPreviewPage"));
const StorefrontPolicyPage = lazyPage(() => import("./StorefrontPolicyPage"));
const StorefrontCartPage = lazyPage(() => import("./StorefrontCartPage"));
const StorefrontBundlePage = lazyPage(() => import("./StorefrontBundlePage"));
const StorefrontCampaignPage = lazyPage(() => import("./StorefrontCampaignPage"));
const CustomerAuthPage = lazyPage(() => import("./CustomerAuthPage"));
const StorefrontCheckoutPage = lazyPage(() => import("./StorefrontCheckoutPage"));
const CustomerOrdersPage = lazyPage(() => import("./CustomerOrdersPage"));
const CustomerOrderDetailPage = lazyPage(() => import("./CustomerOrderDetailPage"));
const StorefrontTrackOrderPage = lazyPage(() => import("./StorefrontTrackOrderPage"));
const StorefrontNumberOwnerPage = lazyPage(() => import("./StorefrontNumberOwnerPage"));
// ع-15 — built from Astryx; lazy, so the design system's stylesheet comes only with it.
const StorefrontHelpPage = lazyPage(() => import("./StorefrontHelpPage"));
const StorefrontPrivacyPage = lazyPage(() => import("./StorefrontPrivacyPage")); // ق-505

/** The shop around its page — or, for a link to no store, the plain «no such store» (ق-380). */
function Shop({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { faceProblem, customer, accountUnread, loading, refreshAll } = useStorefront();
  if (faceProblem === "missing") return <StoreNotFound />;
  // ق-483: his own pages ask nobody to sign in because the answer to «who is he» was lost.
  const his = /\/account\/(?!login$|register$)/.test(location);
  const unread = his && accountUnread && !customer && !loading;
  return (
    <StorefrontShell>
      <FaceNotice />
      {unread ? (
        <ErrorState message={t("storefront.accountUnread")} retry={() => void refreshAll()} />
      ) : (
        children
      )}
    </StorefrontShell>
  );
}

export default function StorefrontWrapper() {
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const [location] = useLocation();
  useWebManifest(`/api/store/${encodeURIComponent(storeSlug)}/manifest.webmanifest`); // ت-7
  let page = <StorefrontHomePage />;
  if (/\/(products|categories\/[^/]+)$/.test(location)) page = <StorefrontCatalogPage />;
  // ق-211: the merchant's own footer pages, drawn by the same component as the policies.
  else if (/\/(policies|pages)\/[^/]+$/.test(location)) page = <StorefrontPolicyPage />;
  else if (/\/products\/[^/]+$/.test(location)) page = <StorefrontProductPage />;
  // ق-281: a 24-hour link to a product shoppers cannot see yet.
  else if (/\/preview\/[^/]+$/.test(location)) page = <StorefrontPreviewPage />;
  else if (/\/bundles\/[^/]+$/.test(location)) page = <StorefrontBundlePage />;
  else if (/\/collections\/[^/]+$/.test(location))
    page = <StorefrontCampaignPage />; // م-7
  else if (/\/cart$/.test(location)) page = <StorefrontCartPage />;
  else if (/\/account\/(login|register)$/.test(location)) page = <CustomerAuthPage />;
  else if (/\/checkout$/.test(location)) page = <StorefrontCheckoutPage />;
  else if (/\/account\/orders\/[^/]+$/.test(location)) page = <CustomerOrderDetailPage />;
  else if (/\/account\/orders$/.test(location)) page = <CustomerOrdersPage />;
  else if (/\/account\/wishlist$/.test(location)) page = <CustomerWishlistPage />;
  else if (/\/account\/returns$/.test(location)) page = <CustomerReturnsPage />;
  else if (/\/account\/addresses$/.test(location)) page = <CustomerAddressesPage />;
  else if (/\/account\/preferences$/.test(location)) page = <CustomerPreferencesPage />;
  else if (/\/account\/messages$/.test(location)) page = <CustomerMessagesPage />;
  // CD-1a: the public «أين طلبي؟» page — inside the storefront shell, but it
  // needs no customer session of any kind.
  else if (/\/track$/.test(location)) page = <StorefrontTrackOrderPage />;
  else if (/\/number$/.test(location))
    page = <StorefrontNumberOwnerPage />; // ق-515
  else if (/\/help$/.test(location)) page = <StorefrontHelpPage />;
  else if (/\/privacy$/.test(location)) page = <StorefrontPrivacyPage />;
  return (
    <StorefrontProvider slug={storeSlug}>
      <Shop>
        <Suspense fallback={<RouteLoading />}>{page}</Suspense>
      </Shop>
    </StorefrontProvider>
  );
}
