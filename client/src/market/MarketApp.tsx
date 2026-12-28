/**
 * The shopper's marketplace app (docs/history/MARKETPLACE_PLAN.md). Mounted under
 * `/market` with wouter's `nest`, so every path inside is written relative to
 * it ("/stores", not "/market/stores") and the whole app can later move to the
 * root of its own host by changing one line in App.tsx.
 */
import "@/i18n/for-market"; // first: its words
import { lazyScreen } from "@/lib/lazy-page";
import { Route, Switch } from "wouter";
import { MarketShell } from "./MarketShell";
import { MarketHomePage } from "./pages/MarketHomePage";
import { MarketNotFoundPage } from "./pages/MarketNotFoundPage";

// G-20: the shell and the front page come first; every other page's code when it is opened.
const MarketCartPage = lazyScreen(() => import("./pages/MarketCartPage"), "MarketCartPage");
const MarketCheckoutPage = lazyScreen(
  () => import("./pages/MarketCheckoutPage"),
  "MarketCheckoutPage"
);
const marketOrdersPages = () => import("./pages/MarketOrdersPages");
const MarketOrderPage = lazyScreen(marketOrdersPages, "MarketOrderPage");
const MarketOrdersPage = lazyScreen(marketOrdersPages, "MarketOrdersPage");
const MarketRatingsPage = lazyScreen(marketOrdersPages, "MarketRatingsPage");
const MarketCampaignPage = lazyScreen(
  () => import("./pages/MarketCampaignPage"),
  "MarketCampaignPage"
);
const marketRewardsPages = () => import("./pages/MarketRewardsPages");
const MarketCouponPage = lazyScreen(marketRewardsPages, "MarketCouponPage");
const MarketCouponsPage = lazyScreen(marketRewardsPages, "MarketCouponsPage");
const MarketPointsPage = lazyScreen(marketRewardsPages, "MarketPointsPage");
const marketWheelPage = () => import("./pages/MarketWheelPage");
const MarketWheelLogPage = lazyScreen(marketWheelPage, "MarketWheelLogPage");
const MarketWheelPage = lazyScreen(marketWheelPage, "MarketWheelPage");
const marketReelsPage = () => import("./pages/MarketReelsPage");
const MarketReelPage = lazyScreen(marketReelsPage, "MarketReelPage");
const MarketReelsPage = lazyScreen(marketReelsPage, "MarketReelsPage");
const marketTicketsPages = () => import("./pages/MarketTicketsPages");
const MarketNewTicketPage = lazyScreen(marketTicketsPages, "MarketNewTicketPage");
const MarketTicketPage = lazyScreen(marketTicketsPages, "MarketTicketPage");
const MarketTicketsPage = lazyScreen(marketTicketsPages, "MarketTicketsPage");
const marketHelpPages = () => import("./pages/MarketHelpPages");
const MarketContactPage = lazyScreen(marketHelpPages, "MarketContactPage");
const MarketFavouritesPage = lazyScreen(marketHelpPages, "MarketFavouritesPage");
const MarketFeedbackPage = lazyScreen(marketHelpPages, "MarketFeedbackPage");
const MarketHelpPage = lazyScreen(marketHelpPages, "MarketHelpPage");
const MarketNotificationsRoute = lazyScreen(
  () => import("./pages/MarketNotificationsRoute"),
  "MarketNotificationsRoute"
);
const marketAccountPages = () => import("./pages/MarketAccountPages");
const MarketAccountInfoPage = lazyScreen(marketAccountPages, "MarketAccountInfoPage");
const MarketAccountPage = lazyScreen(marketAccountPages, "MarketAccountPage");
const MarketAddressesPage = lazyScreen(marketAccountPages, "MarketAddressesPage");
const MarketAddressFormPage = lazyScreen(marketAccountPages, "MarketAddressFormPage");
const MarketConfirmEmailPage = lazyScreen(
  () => import("./pages/MarketSignInPages"),
  "MarketConfirmEmailPage"
);
const MarketCategoriesPage = lazyScreen(
  () => import("./pages/MarketCategoriesPage"),
  "MarketCategoriesPage"
);
const MarketCategoryPage = lazyScreen(
  () => import("./pages/MarketCategoryPage"),
  "MarketCategoryPage"
);
const MarketBrandPage = lazyScreen(() => import("./pages/MarketBrandPage"), "MarketBrandPage");
const MarketSearchPage = lazyScreen(() => import("./pages/MarketSearchPage"), "MarketSearchPage");
const MarketImageSearchPage = lazyScreen(
  () => import("./pages/MarketImageSearchPage"),
  "MarketImageSearchPage"
);
const MarketPayPage = lazyScreen(() => import("./pages/MarketPayPage"), "MarketPayPage");
const MarketPartnerEnterPage = lazyScreen(
  () => import("./pages/MarketPartnerPages"),
  "MarketPartnerEnterPage"
);
const MarketProductPage = lazyScreen(
  () => import("./pages/MarketProductPage"),
  "MarketProductPage"
);
const marketSectionPages = () => import("./pages/MarketSectionPages");
const MarketCollectionPage = lazyScreen(marketSectionPages, "MarketCollectionPage");
const MarketMallPage = lazyScreen(marketSectionPages, "MarketMallPage");
const MarketSectionPage = lazyScreen(marketSectionPages, "MarketSectionPage");
const MarketStoresPage = lazyScreen(() => import("./pages/MarketStoresPage"), "MarketStoresPage");
const MarketStorePage = lazyScreen(() => import("./pages/MarketStorePage"), "MarketStorePage");
const MarketStoreReviewsPage = lazyScreen(
  () => import("./pages/MarketStoreReviewsPage"),
  "MarketStoreReviewsPage"
);
const MarketStoreProductsPage = lazyScreen(
  () => import("./pages/MarketStoreProductsPage"),
  "MarketStoreProductsPage"
);
const marketMessagesPages = () => import("./pages/MarketMessagesPages");
const MarketConversationPage = lazyScreen(marketMessagesPages, "MarketConversationPage");
const MarketMessagesPage = lazyScreen(marketMessagesPages, "MarketMessagesPage");
const marketMapPages = () => import("./pages/MarketMapPages"); // carries Leaflet (M11)
const MarketMapPage = lazyScreen(marketMapPages, "MarketMapPage");
const MarketRoutePage = lazyScreen(marketMapPages, "MarketRoutePage");

export default function MarketApp() {
  return (
    <MarketShell>
      <Switch>
        <Route path="/" component={MarketHomePage} />
        <Route path="/stores" component={MarketStoresPage} />
        <Route path="/map" component={MarketMapPage} />
        <Route path="/route" component={MarketRoutePage} />
        <Route path="/s/:slug/reviews" component={MarketStoreReviewsPage} />
        <Route path="/s/:slug/products" component={MarketStoreProductsPage} />
        <Route path="/s/:slug" component={MarketStorePage} />
        <Route path="/categories" component={MarketCategoriesPage} />
        <Route path="/c/:slug" component={MarketCategoryPage} />
        <Route path="/p/:id" component={MarketProductPage} />
        <Route path="/section/:key" component={MarketSectionPage} />
        <Route path="/collection/:slug" component={MarketCollectionPage} />
        <Route path="/mall/:slug" component={MarketMallPage} />
        <Route path="/brand/:slug" component={MarketBrandPage} />
        <Route path="/cart" component={MarketCartPage} />
        <Route path="/checkout/:slug" component={MarketCheckoutPage} />
        <Route path="/pay/:id" component={MarketPayPage} />
        <Route path="/partner" component={MarketPartnerEnterPage} />
        <Route path="/orders" component={MarketOrdersPage} />
        <Route path="/orders/:id" component={MarketOrderPage} />
        <Route path="/ratings" component={MarketRatingsPage} />
        <Route path="/favourites" component={MarketFavouritesPage} />
        <Route path="/notifications" component={MarketNotificationsRoute} />
        <Route path="/help" component={MarketHelpPage} />
        <Route path="/help/contact" component={MarketContactPage} />
        <Route path="/feedback" component={MarketFeedbackPage} />
        <Route path="/campaign/:slug" component={MarketCampaignPage} />
        <Route path="/coupons" component={MarketCouponsPage} />
        <Route path="/coupons/:code" component={MarketCouponPage} />
        <Route path="/points" component={MarketPointsPage} />
        <Route path="/wheel" component={MarketWheelPage} />
        <Route path="/wheel/log" component={MarketWheelLogPage} />
        <Route path="/reels" component={MarketReelsPage} />
        <Route path="/reels/:id" component={MarketReelPage} />
        <Route path="/messages" component={MarketMessagesPage} />
        <Route path="/messages/:id" component={MarketConversationPage} />
        <Route path="/tickets" component={MarketTicketsPage} />
        <Route path="/tickets/new" component={MarketNewTicketPage} />
        <Route path="/tickets/:id" component={MarketTicketPage} />
        <Route path="/confirm-email" component={MarketConfirmEmailPage} />
        <Route path="/account" component={MarketAccountPage} />
        <Route path="/account/info" component={MarketAccountInfoPage} />
        <Route path="/account/addresses" component={MarketAddressesPage} />
        <Route path="/account/addresses/:id" component={MarketAddressFormPage} />
        <Route path="/search/image" component={MarketImageSearchPage} />
        <Route path="/search" component={MarketSearchPage} />
        <Route component={MarketNotFoundPage} />
      </Switch>
    </MarketShell>
  );
}
