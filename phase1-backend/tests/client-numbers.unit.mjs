/**
 * Platform review 3, the whole client: the logic under three screens, without a browser.
 *
 *   - Money typed by a person: the till read «5000.00» as 500000, and an emptied price field was
 *     sent as 0 (a free plan, free delivery).
 *   - The market cart: a refresh begun before an add, answering after it, published the cart
 *     without the new line.
 *   - A dropped connection: the market showed the browser's English «Failed to fetch», signed the
 *     shopper out, called a missing order «not found», and left the cart page spinning.
 *   - «Load more» twice: the same page appended twice.
 *   - A new platform logo reached only headers mounted after it.
 */
import assert from "node:assert/strict";

const { parseIqd } = await import("../../client/src/pages/till/shared.tsx");
const { wholeNumber, requireWhole } = await import("../../client/src/lib/whole-number.ts");

// ── the till ──────────────────────────────────────────────────────────────
assert.equal(parseIqd("5000.00"), 5000, "a decimal point is not a digit separator");
assert.equal(parseIqd("٥٠٠٠٫٥"), 5000, "nor the Arabic one");
assert.equal(parseIqd("25000.0"), 25000);
assert.equal(parseIqd("1,500,000"), 1500000, "commas group thousands");
assert.equal(parseIqd("1.500.000"), 1500000, "so do dots in threes");
assert.equal(parseIqd("٢٥٬٠٠٠"), 25000);
assert.equal(parseIqd(""), 0);

// ── a price field ─────────────────────────────────────────────────────────
assert.equal(wholeNumber(""), null, "an emptied field is no number, not 0");
assert.equal(wholeNumber("  "), null);
assert.equal(wholeNumber("abc"), null);
assert.equal(wholeNumber("-5"), null);
assert.equal(wholeNumber("25,000"), 25000, "a grouped price is that price, not NaN");
assert.equal(wholeNumber("٢٥٠٠٠"), 25000);
assert.equal(wholeNumber("0"), 0, "a typed 0 is still 0");
assert.throws(() => requireWhole("", "السعر الشهري"), /السعر الشهري/);

// ── the market: answers in order, and Arabic when the connection drops ─────
const replies = [];
globalThis.fetch = (url, init) =>
  new Promise((resolve, reject) => replies.push({ url, init, resolve, reject }));
const answer = (index, body) =>
  replies[index].resolve(new Response(JSON.stringify(body), { status: 200 }));
const cartOf = (count) => ({ version: count, count, stores: [] });

const { refreshCart, cartWrite, marketCartNow } =
  await import("../../client/src/market/market-cart.ts");
// A cart that cannot be read, with none on screen, is a failure the page can show — not a spinner.
const { marketCartFailedNow } = await import("../../client/src/market/market-cart.ts");
const firstRead = refreshCart();
replies[0].reject(new TypeError("Failed to fetch"));
await firstRead;
assert.equal(marketCartNow(), null);
assert.equal(marketCartFailedNow(), true, "the cart page is told it failed");
replies.length = 0;

const refreshing = refreshCart(); // begun first…
const adding = cartWrite("/api/market/cart/items", { method: "POST", body: "{}" });
answer(1, cartOf(3)); // …the add answers first
await adding;
answer(0, cartOf(2)); // …and the older refresh last
await refreshing;
assert.equal(marketCartNow()?.count, 3, "an older answer does not repaint a newer cart");
assert.equal(marketCartFailedNow(), false, "and the failure is over");

const { t } = await import("../../client/src/i18n/index.ts");
const { marketGet } = await import("../../client/src/market/market-api.ts");
globalThis.fetch = () => Promise.reject(new TypeError("Failed to fetch"));
await assert.rejects(marketGet("/api/market/home"), (error) => {
  assert.equal(error.message, t("net.notArrived"));
  return true;
});

// One failed read of the session is not «signed out»: it is tried again.
const { loadShopper, shopperNow, accountCall } =
  await import("../../client/src/market/market-shopper.ts");
const seen = [];
const sessionReplies = [503, 0, 200];
globalThis.fetch = async (url) => {
  seen.push(url);
  const status = sessionReplies.shift();
  if (status === 0) throw new TypeError("Failed to fetch");
  return new Response(JSON.stringify({ shopper: { id: "s1" } }), { status });
};
await loadShopper();
assert.equal(seen.length, 3, "a 5xx and a dropped connection are retried");
assert.equal(shopperNow().status, "signed-in", "and he stays signed in");
globalThis.fetch = async () => new Response("{}", { status: 401 });
await loadShopper();
assert.equal(shopperNow().status, "signed-out", "the server refusing the session signs him out");

// A missing order is a 404; a dropped connection is not.
globalThis.fetch = async () =>
  new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "x" } }), { status: 404 });
await assert.rejects(accountCall("/api/market/orders/x"), (error) => error.status === 404);
globalThis.fetch = () => Promise.reject(new TypeError("Failed to fetch"));
await assert.rejects(accountCall("/api/market/orders/x"), (error) => {
  assert.notEqual(error.status, 404);
  assert.equal(error.message, t("net.notArrived"));
  return true;
});

// «Load more» returning rows already shown does not show them twice.
const { appendNew } = await import("../../client/src/market/use-market-list.ts");
assert.deepEqual(
  appendNew([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 3 }]).map((row) => row.id),
  [1, 2, 3]
);

// A new logo reaches the marks already on screen.
const brand = await import("../../client/src/hooks/usePlatformBrand.ts");
const logo = { url: "/logo-2.png", contentType: "image/png", version: "2" };
globalThis.fetch = async () => new Response(JSON.stringify({ logo }), { status: 200 });
const pushed = new Promise((resolve) => brand.subscribePlatformBrand(resolve));
brand.invalidatePlatformBrand();
const told = await Promise.race([pushed, new Promise((r) => setTimeout(() => r(null), 2000))]);
assert.equal(told?.logo?.version, "2", "the mounted header is told");

console.log(JSON.stringify({ suite: "client-numbers", status: "passed" }));
