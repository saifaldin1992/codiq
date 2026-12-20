/**
 * ق-327 — speed measured on the visitor's own device and sent to our own server. Nothing in a
 * report can name the visitor: the metric, its value, the kind of page and «mobile» or
 * «desktop». No cookie is read or written, which is why it runs without the consent banner.
 *
 * The library is loaded after the page has painted, so it costs the first load nothing; its
 * observers read the browser's buffered entries, so a late start still sees the whole load.
 * Each metric is sent once per page load, when the page is hidden (the moment its final value
 * is known), in one beacon. A browser driven by automation is not a visitor and sends nothing.
 */
type Surface = "market" | "storefront" | "merchant" | "platform" | "till" | "landing";
type Metric = { name: string; value: number };

const ENDPOINT = "/api/public/vitals";

/** The kind of page — never the path, which can carry a store, an order or a token. */
export function surfaceOf(path: string): Surface | null {
  if (path === "/") return "landing";
  if (/^\/merchant\/stores\/[^/]+\/till(\/|$)/.test(path)) return "till";
  const first = path.split("/")[1];
  if (first === "market") return "market";
  if (first === "store") return "storefront";
  if (first === "merchant" || first === "staff") return "merchant";
  if (first === "platform") return "platform";
  return null;
}

const deviceClass = () =>
  window.matchMedia("(max-width: 767px), (pointer: coarse)").matches ? "mobile" : "desktop";

export function startWebVitals() {
  const surface = surfaceOf(window.location.pathname);
  if (!surface || navigator.webdriver || typeof navigator.sendBeacon !== "function") return;
  const device = deviceClass();
  const waiting = new Map<string, number>();
  const sent = new Set<string>();
  const flush = () => {
    const metrics: Metric[] = Array.from(waiting, ([name, value]) => ({ name, value }));
    if (metrics.length === 0) return;
    waiting.clear();
    metrics.forEach((metric) => sent.add(metric.name));
    const body = new Blob([JSON.stringify({ surface, device, metrics })], {
      type: "application/json",
    });
    navigator.sendBeacon(ENDPOINT, body);
  };
  const keep = (metric: Metric) => {
    if (!sent.has(metric.name)) waiting.set(metric.name, metric.value);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  window.addEventListener("pagehide", flush);
  void import("web-vitals").then(({ onCLS, onFCP, onINP, onLCP, onTTFB }) => {
    for (const watch of [onCLS, onFCP, onINP, onLCP, onTTFB]) watch(keep);
  });
}
