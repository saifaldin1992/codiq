/**
 * codiq phase 20B-3 — ad pixels (D-26), storefront-only injection.
 *
 * STRUCTURAL GUARANTEE: this module is imported (and initialized) EXCLUSIVELY
 * by StorefrontProvider. Dashboards (owner/merchant/staff) never mount that
 * provider, so no dashboard page can ever load a third-party marketing script.
 *
 * The ids arrive from GET /store/:slug/public-config, which only returns them
 * when the merchant enabled the integration AND each id passed the strict
 * server-side format validation. The same patterns are re-checked here before
 * anything touches the DOM — defense in depth, never the primary defense.
 *
 * Events (client-side, best-effort):
 * - PageView on every storefront route change, and ViewContent for a product's page (ق-569);
 * - AddToCart after a SUCCESSFUL addCartItem (value = chosen variant price);
 * - Purchase on checkout success ONLY when the response was not an idempotent
 *   replay (!replayed) — a replayed checkout must never double-count.
 *
 * Future CSP note (D-34): when helmet lands, allow the three script origins on
 * STOREFRONT pages only — connect.facebook.net, analytics.tiktok.com,
 * www.googletagmanager.com. Dashboard pages get no third-party script origin.
 * The policy must ALSO include worker-src 'self' (and a script-src 'self' that
 * covers /sw.js) or shipped POS-offline dies silently — the till's service
 * worker simply fails to register, with no error surfaced anywhere.
 * The server tells Meta of the same orders (ق-570, modules/meta-purchases): the Purchase here says
 * the order's id with it, and Meta counts the two once.
 *
 * Ideas study ت-3 adds the Snap Pixel (sc-static.net, events to tr.snapchat.com). ح-5: nothing
 * here runs before the shopper accepts the consent bar — StorefrontProvider calls init only
 * after an answer, so until then every event waits in `pendingEvents` (capped).
 */

export type StorefrontPixelIds = {
  metaPixelId?: string;
  tiktokPixelId?: string;
  ga4MeasurementId?: string;
  snapPixelId?: string;
};

const META_PIXEL_ID_PATTERN = /^[0-9]{5,20}$/;
const TIKTOK_PIXEL_ID_PATTERN = /^[A-Z0-9]{10,30}$/;
const GA4_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{4,20}$/;
const SNAP_PIXEL_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** A shopper who never answers the consent bar must not grow this queue forever. */
const MAX_PENDING = 50;

type PixelWindow = Window & {
  fbq?: ((...args: unknown[]) => void) & {
    callMethod?: (...args: unknown[]) => void;
    queue: unknown[];
    push: unknown;
    loaded: boolean;
    version: string;
  };
  _fbq?: unknown;
  ttq?: any;
  TiktokAnalyticsObject?: string;
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  snaptr?: ((...args: unknown[]) => void) & {
    handleRequest?: (...args: unknown[]) => void;
    queue: unknown[];
  };
};

let initialized = false;
let active: { meta?: string; tiktok?: string; ga4?: string; snap?: string } = {};
/** Events fired before the async public-config fetch resolves wait here. */
const pendingEvents: Array<() => void> = [];

function loadScript(src: string) {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

/** Official Meta base snippet, written as TS: stub fbq, then load fbevents.js. */
function injectMeta(pixelId: string, w: PixelWindow) {
  if (!w.fbq) {
    const stub: any = (...args: unknown[]) => {
      stub.callMethod ? stub.callMethod(...args) : stub.queue.push(args);
    };
    stub.queue = [];
    stub.push = stub;
    stub.loaded = true;
    stub.version = "2.0";
    w.fbq = stub;
    if (!w._fbq) w._fbq = stub;
    loadScript("https://connect.facebook.net/en_US/fbevents.js");
  }
  w.fbq!("init", pixelId);
}

/** Official TikTok snippet, written as TS: method stubs + ttq.load(id). */
function injectTikTok(pixelId: string, w: PixelWindow) {
  w.TiktokAnalyticsObject = "ttq";
  const ttq: any = (w.ttq = w.ttq ?? []);
  const methods = [
    "page",
    "track",
    "identify",
    "instances",
    "debug",
    "on",
    "off",
    "once",
    "ready",
    "alias",
    "group",
    "enableCookie",
    "disableCookie",
  ];
  const setAndDefer = (target: any, method: string) => {
    target[method] = (...args: unknown[]) => target.push([method, ...args]);
  };
  for (const method of methods) setAndDefer(ttq, method);
  ttq.instance = (name: string) => {
    const instance = ttq._i?.[name] ?? [];
    for (const method of methods) setAndDefer(instance, method);
    return instance;
  };
  ttq.load = (id: string) => {
    const src = "https://analytics.tiktok.com/i18n/pixel/events.js";
    ttq._i = ttq._i ?? {};
    ttq._i[id] = [];
    ttq._i[id]._u = src;
    ttq._t = ttq._t ?? {};
    ttq._t[id] = +new Date();
    ttq._o = ttq._o ?? {};
    loadScript(`${src}?sdkid=${id}&lib=ttq`);
  };
  ttq.load(pixelId);
}

/** Official gtag.js bootstrap; page_view is sent manually on route changes. */
function injectGa4(measurementId: string, w: PixelWindow) {
  w.dataLayer = w.dataLayer ?? [];
  if (!w.gtag) {
    w.gtag = function gtag() {
      // gtag REQUIRES the Arguments object itself (not a spread array).
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer!.push(arguments);
    };
  }
  loadScript(`https://www.googletagmanager.com/gtag/js?id=${measurementId}`);
  w.gtag("js", new Date());
  w.gtag("config", measurementId, { send_page_view: false });
}

/** Official Snap Pixel base snippet, written as TS: stub snaptr, then load scevent.min.js. */
function injectSnap(pixelId: string, w: PixelWindow) {
  if (!w.snaptr) {
    const stub = Object.assign(
      (...args: unknown[]) => {
        if (stub.handleRequest) stub.handleRequest(...args);
        else stub.queue.push(args);
      },
      { queue: [] as unknown[] }
    ) as NonNullable<PixelWindow["snaptr"]>;
    w.snaptr = stub;
    loadScript("https://sc-static.net/scevent.min.js");
  }
  w.snaptr!("init", pixelId, {});
}

/**
 * ق-539: the shopper left this store without a page load. A third-party script cannot be taken out
 * of a page, so one that loaded any is loaded afresh, and the next store starts clean.
 */
export function leaveStorePixels(slug: string) {
  const home = `/store/${encodeURIComponent(slug)}`;
  if (`${window.location.pathname}/`.startsWith(`${home}/`)) return;
  pendingEvents.length = 0;
  const loaded = Object.values(active).some(Boolean);
  active = {};
  if (loaded) window.location.reload();
  else initialized = false;
}

/**
 * Called by StorefrontProvider with the public-config pixels (or {} when the
 * store has none). Idempotent: a second call for the same store is ignored;
 * another store's comes after `leaveStorePixels`.
 */
export function initStorefrontPixels(ids: StorefrontPixelIds) {
  if (initialized || typeof document === "undefined") return;
  initialized = true;
  const w = window as unknown as PixelWindow;
  const meta =
    ids.metaPixelId && META_PIXEL_ID_PATTERN.test(ids.metaPixelId) ? ids.metaPixelId : undefined;
  const tiktok =
    ids.tiktokPixelId && TIKTOK_PIXEL_ID_PATTERN.test(ids.tiktokPixelId)
      ? ids.tiktokPixelId
      : undefined;
  const ga4 =
    ids.ga4MeasurementId && GA4_MEASUREMENT_ID_PATTERN.test(ids.ga4MeasurementId)
      ? ids.ga4MeasurementId
      : undefined;
  if (meta) injectMeta(meta, w);
  if (tiktok) injectTikTok(tiktok, w);
  const snap =
    ids.snapPixelId && SNAP_PIXEL_ID_PATTERN.test(ids.snapPixelId) ? ids.snapPixelId : undefined;
  if (ga4) injectGa4(ga4, w);
  if (snap) injectSnap(snap, w);
  active = { meta, tiktok, ga4, snap };
  const queued = pendingEvents.splice(0, pendingEvents.length);
  for (const event of queued) event();
}

function dispatch(event: () => void) {
  if (!initialized) {
    if (pendingEvents.length < MAX_PENDING) pendingEvents.push(event);
    return;
  }
  // a pixel-less store: no-op
  if (!active.meta && !active.tiktok && !active.ga4 && !active.snap) return;
  try {
    event();
  } catch {
    /* analytics must never break the storefront */
  }
}

export function trackPageView() {
  dispatch(() => {
    const w = window as unknown as PixelWindow;
    if (active.meta && w.fbq) w.fbq("track", "PageView");
    if (active.tiktok && w.ttq?.page) w.ttq.page();
    if (active.ga4 && w.gtag)
      w.gtag("event", "page_view", {
        page_location: window.location.href,
        page_title: document.title,
      });
    if (active.snap && w.snaptr) w.snaptr("track", "PAGE_VIEW");
  });
}

/**
 * ق-569: which products an event is about, under the number the store's product file gives them, so
 * an ad shows the shopper what he looked at. An order without its list says its worth alone.
 */
const aboutProducts = (productIds: string[]) =>
  productIds.length ? { content_type: "product", content_ids: productIds } : {};

/** A product's page is open: what an ad that brings its visitor back starts from. */
export function trackProductView(valueIqd: number, productId: string) {
  dispatch(() => {
    const w = window as unknown as PixelWindow;
    const said = { value: valueIqd, currency: "IQD", ...aboutProducts([productId]) };
    if (active.meta && w.fbq) w.fbq("track", "ViewContent", said);
    if (active.tiktok && w.ttq?.track) w.ttq.track("ViewContent", said);
  });
}

export function trackAddToCart(valueIqd: number, productId: string) {
  dispatch(() => {
    const w = window as unknown as PixelWindow;
    const said = { value: valueIqd, currency: "IQD", ...aboutProducts([productId]) };
    if (active.meta && w.fbq) w.fbq("track", "AddToCart", said);
    if (active.tiktok && w.ttq?.track) w.ttq.track("AddToCart", said);
    if (active.ga4 && w.gtag) w.gtag("event", "add_to_cart", { value: valueIqd, currency: "IQD" });
    if (active.snap && w.snaptr)
      w.snaptr("track", "ADD_CART", { price: valueIqd, currency: "IQD" });
  });
}

type Placed = { id: string; orderNumber: string; totalIqd: number };

export function trackPurchase({ id, orderNumber, totalIqd }: Placed, productIds: string[]) {
  dispatch(() => {
    const w = window as unknown as PixelWindow;
    const said = { value: totalIqd, currency: "IQD", ...aboutProducts(productIds) };
    if (active.meta && w.fbq) w.fbq("track", "Purchase", said, { eventID: id });
    if (active.tiktok && w.ttq?.track) w.ttq.track("CompletePayment", said);
    if (active.ga4 && w.gtag)
      w.gtag("event", "purchase", {
        value: totalIqd,
        currency: "IQD",
        transaction_id: orderNumber,
      });
    if (active.snap && w.snaptr)
      w.snaptr("track", "PURCHASE", {
        price: totalIqd,
        currency: "IQD",
        transaction_id: orderNumber,
      });
  });
}
