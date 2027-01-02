/**
 * ق-349 — when a page crashes, the screen it falls to is in Arabic, shows no stack trace (it names
 * our files and lines) and offers a way home. It used to say «An unexpected error occurred» and
 * print the whole stack to the shopper.
 */
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

globalThis.React = React; // the client's JSX is compiled in classic mode here
const { default: ErrorBoundary } = await import("../../client/src/components/ErrorBoundary.tsx");

const boom = new Error("secret-detail");
boom.stack = "Error: secret-detail\n    at Checkout (/src/pages/Checkout.tsx:42:7)";

const boundary = new ErrorBoundary({ children: null });
boundary.state = { ...boundary.state, ...ErrorBoundary.getDerivedStateFromError(boom) };
const html = renderToStaticMarkup(boundary.render());

assert.ok(!html.includes("Checkout.tsx"), "the stack trace is not shown");
assert.ok(!html.includes("secret-detail"), "the error message is not shown");
assert.ok(!/[A-Za-z]{3,} [A-Za-z]{3,}/.test(html.replace(/<[^>]*>/g, " ")), "no English words");
assert.match(html, /[\u0600-\u06FF]{3,}/, "the screen speaks Arabic");
assert.match(html, /href="\/"/, "there is a way home");
assert.match(html, /role="alert"/, "a screen reader announces it");

// ق-354 — a page that crashes takes only itself down: the shell around it stays.
const { PageBoundaryCore } = await import("../../client/src/components/ErrorBoundary.tsx");
const page = new PageBoundaryCore({ children: null, className: "page-slot", at: "/a" });
page.state = { ...page.state, ...PageBoundaryCore.getDerivedStateFromError(boom) };
const pageHtml = renderToStaticMarkup(page.render());
assert.match(pageHtml, /^<section class="page-slot">/, "the fallback sits in the page's own slot");
assert.ok(!pageHtml.includes("Checkout.tsx") && !pageHtml.includes("secret-detail"));
assert.match(pageHtml, /role="alert"/);
assert.match(pageHtml, /[\u0600-\u06FF]{3,}/);
assert.ok(!/min-h-screen/.test(pageHtml), "it does not take over the screen");

// Navigating away clears it, so the menu is a real way out; staying put does not.
page.setState = (next) => Object.assign(page.state, next);
page.componentDidUpdate({ at: "/a" });
assert.equal(page.state.hasError, true, "same page: the error stays");
page.props = { ...page.props, at: "/b" };
page.componentDidUpdate({ at: "/a" });
assert.equal(page.state.hasError, false, "another page: it renders afresh");

// Every shell with a menu wraps its page in it.
const { readFileSync } = await import("node:fs");
for (const shell of [
  "components/StorefrontShell.tsx",
  "market/MarketShell.tsx",
  "pages/MerchantDashboard.tsx",
  "pages/OwnerDashboard.tsx",
  "pages/StaffDashboard.tsx",
  "pages/PlatformStaffDashboard.tsx",
]) {
  const source = readFileSync(new URL(`../../client/src/${shell}`, import.meta.url), "utf8");
  assert.match(source, /<PageBoundary[\s>]/, `${shell} wraps its page in PageBoundary`);
}

// ق-355 — the crash reaches our server with its type only: no message, no path.
const beacons = [];
globalThis.window = { location: { pathname: "/merchant/stores/abc/orders/42" } };
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: { sendBeacon: (url, blob) => beacons.push({ url, blob }) },
});
const { reportCrash } = await import("../../client/src/lib/crash-report.ts");
const crash = new TypeError("Cannot read 'phone' of 07701234567");
crash.stack = `TypeError: ${crash.message}
    at a (https://codiq.test/assets/OrderPage-Ab_1-x.js:3:4512)
    at b (https://codiq.test/merchant/stores/abc/orders/42:1:1)`;
reportCrash(crash, "page");
assert.equal(beacons.length, 1, "one report");
assert.equal(beacons[0].url, "/api/public/client-errors");
const sentBody = JSON.parse(await beacons[0].blob.text());
const line = "OrderPage-Ab_1-x.js:3:4512"; // ق-577: of our own built file, and no address
assert.deepEqual(sentBody, { surface: "merchant", boundary: "page", kind: "TypeError", at: line });
const odd = new Error("x");
odd.name = "Err: <script>";
odd.stack = "Err: x\n    at c (https://codiq.test/merchant/stores/abc/orders/42:1:1)";
reportCrash(odd, "app");
const oddBody = JSON.parse(await beacons[1].blob.text());
assert.equal(oddBody.kind, "Error", "an odd type name is not sent");
assert.equal(oddBody.at, undefined, "nor a line that is in none of our files");
globalThis.window.location.pathname = "/status";
reportCrash(new Error("x"), "app");
assert.equal(beacons.length, 2, "a page outside the known kinds sends nothing");

console.log("error-boundary.unit: the crash screen is Arabic, hides the stack, links home");
console.log(
  "error-boundary.unit: a crash is reported by type, page kind, boundary and our own line only"
);
console.log("error-boundary.unit: a crashed page keeps its shell, and navigating clears it");
