/**
 * ق-520 — the scan box and the cart, in a real browser:
 *
 *   1. A code of no product is said out loud and on the screen, and the box is empty for the next.
 *   2. A code beyond the products held on the device is asked of the server and added.
 *   3. A quantity is typed, and a line is removed at once.
 *   4. The cart is still there after a reload; one emptied by mistake comes back.
 *   5. A cart whose sale was already recorded does not come back.
 *   6. Two tabs of one till send one sale at a time, and only one of them keeps the cart.
 *   7. ق-557: a product on a scheduled sale is shown and rung at the shop's price, from the grid
 *      and from a code the device does not hold; when the sale ends its own price is back.
 *
 * Run: pnpm till-counter:browser
 */
import assert from "node:assert/strict";
import { merchantDesk } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `till${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3381, dbUrl });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  browser = desk.browser;
  const { page, store, errors } = desk;
  const create = (sku, name, more = {}) =>
    prisma.product.create({
      data: { storeId: store.id, sku, name, priceIqd: 5000, isActive: true, ...more },
      include: { variants: true },
    });
  // The oldest product, its second option too, is past the 500 the device holds.
  const far = await create("6281000000017", "فلفل بعيد");
  const farOption = await prisma.productVariant.create({
    data: {
      ...{ storeId: store.id, productId: far.id, sku: "6281000000024", name: "كبير" },
      ...{ priceIqd: 7000, stockQuantity: 5, isDefault: false, position: 1 },
    },
  });
  await prisma.product.createMany({
    data: Array.from({ length: 505 }, (_, i) => ({
      ...{ storeId: store.id, sku: `FILL-${i}`, name: `حشو ${i}`, priceIqd: 1000, isActive: true },
      createdAt: new Date(Date.now() + 1000 + i),
    })),
  });
  const near = await create("6281000000031", "كوب قريب", {
    createdAt: new Date(Date.now() + 100_000),
  });
  const cup = near.variants[0];
  await prisma.productVariant.update({ where: { id: cup.id }, data: { stockQuantity: 100 } });
  await prisma.posDevice.create({
    data: { storeId: store.id, label: "كاشير ١", deviceShort: "K7M2" },
  });

  const context = page.context();
  await context.addInitScript(() => {
    window.beeps = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.beeps += 1;
      return start.apply(this, args);
    };
  });
  const till = `${base}/merchant/stores/${store.slug}/till`;
  const at = (id, on = page) => on.getByTestId(id);
  const scan = async (code, on = page) => {
    await at("till-scan", on).focus();
    await on.keyboard.type(code);
    await on.keyboard.press("Enter");
  };
  await page.goto(till);
  await at(`till-add-${cup.id}`).waitFor();

  // ── 1. a code of no product ──────────────────────────────────────────────
  await scan("9999999999999");
  await at("till-scan-missing").filter({ hasText: "9999999999999" }).waitFor();
  assert.equal(await at("till-scan").inputValue(), "", "the box is ready for the next code");
  assert.equal(await page.evaluate(() => window.beeps), 1, "and it is heard");
  await scan(cup.sku);
  await at(`till-line-qty-${cup.id}`).waitFor();
  assert.equal(await at("till-scan-missing").count(), 0, "a good code ends the warning");

  // ── 2. a code the device does not hold ───────────────────────────────────
  assert.equal(await at(`till-add-${farOption.id}`).count(), 0, "the option is not held here");
  // Two codes one after the other, faster than the server answers.
  await scan(farOption.sku);
  await scan(far.sku);
  await at(`till-line-qty-${farOption.id}`).waitFor();
  await at(`till-line-qty-${far.variants[0].id}`).waitFor();
  assert.equal(await at("till-scan").inputValue(), "");

  // ── 3. a quantity typed, a line removed ──────────────────────────────────
  await at(`till-line-qty-${cup.id}`).fill("٤٠");
  await page.keyboard.press("Enter");
  assert.equal(await at(`till-line-qty-${cup.id}`).inputValue(), "40");
  await at(`till-line-qty-${cup.id}`).fill("");
  await page.keyboard.press("Enter");
  assert.equal(await at(`till-line-qty-${cup.id}`).inputValue(), "40", "nothing typed, no change");
  await at(`till-line-remove-${far.variants[0].id}`).click();
  assert.equal(await at(`till-line-qty-${far.variants[0].id}`).count(), 0);
  const total = at("till-total");
  // «حصّل» pressed while the number is still being typed: the sale has it, and goes through.
  await at(`till-line-qty-${cup.id}`).fill("41");
  await page.keyboard.press("F2");
  await at("till-received").waitFor();
  await total.filter({ hasText: "٢١٢٬٠٠٠" }).waitFor();
  await page.keyboard.press("Escape");
  await at(`till-line-qty-${cup.id}`).fill("40");
  await page.keyboard.press("Enter");
  await total.filter({ hasText: "٢٠٧٬٠٠٠" }).waitFor(); // 40 × 5,000 + 7,000

  // A slow device: the scan box takes the keyboard back at the next frame, and by then he is
  // already in another box. What he types stays there.
  await page.evaluate(() => {
    window.quickFrame = window.requestAnimationFrame;
    window.requestAnimationFrame = (act) => window.setTimeout(act, 300);
  });
  await at(`till-line-qty-${cup.id}`).focus();
  await page.keyboard.press("Enter");
  await at("till-discount").focus();
  await page.waitForTimeout(600);
  await page.keyboard.type("1000");
  assert.equal(await at("till-discount").inputValue(), "1000", "typed where he put it");
  assert.equal(await at("till-scan").inputValue(), "");
  await page.evaluate(() => (window.requestAnimationFrame = window.quickFrame));

  // ── 4. the cart outlives the page ────────────────────────────────────────
  await at("till-discount").fill("2000");
  await page.waitForTimeout(400);
  await page.reload();
  await total.filter({ hasText: "٢٠٥٬٠٠٠" }).waitFor();
  assert.equal(await at(`till-line-qty-${cup.id}`).inputValue(), "40");
  await at("till-exit").click();
  await at("till-stay").click();
  await at("till-clear-cart").click();
  assert.equal(await at(`till-line-qty-${cup.id}`).count(), 0);
  await at("till-cart-undo").click();
  await total.filter({ hasText: "٢٠٥٬٠٠٠" }).waitFor();

  // Yesterday's cart is nobody's.
  await page.waitForTimeout(400);
  const age = (hours) =>
    page.evaluate(
      ([name, ms]) =>
        new Promise((resolve, reject) => {
          const open = indexedDB.open(name);
          open.onsuccess = () => {
            const kv = open.result.transaction("kv", "readwrite").objectStore("kv");
            const read = kv.get("cart");
            read.onsuccess = () => {
              kv.put({ ...read.result, at: Date.now() - ms }, "cart").onsuccess = resolve;
            };
          };
          open.onerror = reject;
        }),
      [`codiq-till:${store.slug}`, hours * 3_600_000]
    );
  await age(13);
  await page.reload();
  await at(`till-add-${cup.id}`).waitFor();
  await page.waitForTimeout(500);
  assert.equal(await at(`till-line-qty-${cup.id}`).count(), 0, "yesterday's cart is gone");
  await scan(cup.sku);
  await at(`till-line-qty-${cup.id}`).waitFor();

  // ── 5. the sale is recorded, its answer is lost, the page is closed ──────
  let recorded;
  const arrived = new Promise((resolve) => (recorded = resolve));
  await page.route("**/pos/tickets", async (route) => {
    await route.fetch();
    recorded(); // and the answer never comes back
  });
  await page.keyboard.press("F2");
  await at("till-received").fill("250000");
  await at("till-confirm").click();
  await arrived;
  await page.unroute("**/pos/tickets");
  await page.reload();
  await at("till-scan").waitFor();
  await page.waitForTimeout(1500);
  assert.equal(await at(`till-line-qty-${cup.id}`).count(), 0, "a recorded sale is not rung again");
  assert.equal(await prisma.storeOrder.count({ where: { storeId: store.id } }), 1);

  // ── 6. two tabs of one till ──────────────────────────────────────────────
  await scan(cup.sku);
  await at(`till-line-qty-${cup.id}`).waitFor();
  const second = await context.newPage();
  await second.goto(till);
  await at(`till-add-${cup.id}`, second).waitFor();
  await second.waitForTimeout(1200);
  assert.equal(await at(`till-line-qty-${cup.id}`, second).count(), 0, "one cart, in one tab");
  let sent = 0;
  let firstSent;
  let letGo;
  const first = new Promise((resolve) => (firstSent = resolve));
  const held = new Promise((resolve) => (letGo = resolve));
  await context.route("**/pos/tickets", async (route) => {
    sent += 1;
    firstSent();
    await held;
    await route.continue();
  });
  await scan(cup.sku, second);
  await at(`till-line-qty-${cup.id}`, second).waitFor();
  const pay = async (on) => {
    await at("till-collect", on).click();
    await at("till-received", on).fill("5000");
    await at("till-confirm", on).click();
  };
  await pay(page);
  await first;
  await pay(second);
  await second.waitForTimeout(800);
  assert.equal(sent, 1, "the second tab waits while the first is sending");
  letGo();
  await at("till-order-number").waitFor();
  await at("till-order-number", second).waitFor();
  assert.equal(await prisma.storeOrder.count({ where: { storeId: store.id } }), 3);
  assert.equal(await page.evaluate(() => navigator.storage.persist !== undefined), true);

  // ── 7. a scheduled sale ──────────────────────────────────────────────────
  await second.close();
  const ends = Date.now() + 3_600_000;
  const window = { saleStartsAt: new Date(ends - 7_200_000), saleEndsAt: new Date(ends) };
  await prisma.product.updateMany({
    where: { id: { in: [near.id, far.id] } },
    data: { salePercent: 15, ...window },
  });
  await page.clock.install();
  await page.reload();
  const card = at(`till-add-${cup.id}`);
  await card.getByText("٤٬٢٥٠").waitFor();
  await card.click();
  await total.filter({ hasText: "٤٬٢٥٠" }).waitFor();
  await scan(farOption.sku);
  await total.filter({ hasText: "١٠٬٢٠٠" }).waitFor(); // 4,250 + 7,000 less 15%
  await at("till-clear-cart").click();
  await page.clock.fastForward("01:01:00");
  await card.getByText("٥٬٠٠٠").waitFor();

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ suite: "till-counter-browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
