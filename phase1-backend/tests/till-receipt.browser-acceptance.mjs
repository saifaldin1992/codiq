/**
 * ق-521 — the till's receipt, in a real browser:
 *
 *   1. The merchant sets it once: 58 mm, printed by itself, a last line; the sample follows him.
 *   2. A sale prints alone, on a page as wide as the roll, with its number and a barcode.
 *   3. Without a connection it prints the same, with the full number the sale keeps once it arrives.
 *   4. After a reload with no connection the paper is still the store's own, and the count goes on.
 *   5. A second copy comes from the list of sales, and says what the first one said.
 *
 * Run: pnpm till-receipt:browser
 */
import assert from "node:assert/strict";
import sharp from "sharp";
import { merchantDesk } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `slip${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3383, dbUrl });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  browser = desk.browser;
  const { page, store, errors } = desk;
  await prisma.store.update({
    where: { id: store.id },
    data: {
      name: "بيت الخزف",
      addressLine: "الكرادة",
      city: "بغداد",
      supportPhone: "+9647705550142",
    },
  });
  const cup = await prisma.product.create({
    data: { storeId: store.id, sku: "CUP", name: "كوب خزف أزرق", priceIqd: 6000, isActive: true },
    include: { variants: true },
  });
  const cupId = cup.variants[0].id;
  await prisma.productVariant.update({ where: { id: cupId }, data: { stockQuantity: 50 } });
  await prisma.posDevice.create({
    data: { storeId: store.id, label: "كاشير الواجهة", deviceShort: "K7M2" },
  });

  const context = page.context();
  // The printer: what would have come out of it, and the page it was told about.
  await context.addInitScript(() => {
    window.papers = [];
    window.print = () => {
      const sheet = document.querySelector("[data-print-root]");
      window.papers.push({
        text: sheet.querySelector(".cq-paper").textContent,
        code: sheet.querySelector("[data-barcode]")?.dataset.barcode,
        page: sheet.querySelector("style").textContent,
        alone: document.body.dataset.printOnly,
      });
    };
  });
  const at = (id) => page.getByTestId(id);
  const papers = async (count) => {
    await page.waitForFunction((wanted) => window.papers.length >= wanted, count);
    const all = await page.evaluate(() => window.papers);
    assert.equal(all.length, count, "one sale, one paper");
    return all.at(-1);
  };

  // ── 1. set once ──────────────────────────────────────────────────────────
  const logo = await sharp({ create: { width: 200, height: 80, channels: 3, background: "black" } })
    .png()
    .toBuffer();
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard/settings/pos`);
  const card = at("receipt-settings");
  await card.getByText("بيت الخزف").waitFor();
  await at("receipt-paper-58").click();
  await at("receipt-auto").click();
  await at("receipt-foot").fill("الإرجاع خلال ٧ أيام مع هذا الوصل");
  await card.locator(".cq-paper[data-paper='58']").waitFor();
  await card.getByText("الإرجاع خلال ٧ أيام مع هذا الوصل").waitFor();
  await at("receipt-save").click();
  await card.getByRole("status").waitFor();
  await page.route("**/pos/setup", async (route) => {
    const reply = await route.fetch();
    const body = await reply.json();
    body.shop.logoUrl = "/logo-of-the-test.png";
    await route.fulfill({ response: reply, json: body });
  });
  await context.route("**/logo-of-the-test.png", (route) =>
    route.fulfill({ body: logo, contentType: "image/png" })
  );

  // ── 2. a sale prints alone ───────────────────────────────────────────────
  const sell = async (received) => {
    await at("till-scan").fill("CUP");
    await page.keyboard.press("Enter");
    await at(`till-line-qty-${cupId}`).waitFor();
    await page.keyboard.press("F2");
    await at("till-received").fill(String(received));
    await at("till-confirm").click();
  };
  const till = `${base}/merchant/stores/${store.slug}/till`;
  await page.goto(till);
  await at(`till-add-${cupId}`).waitFor();
  await page.waitForLoadState("networkidle");
  await sell(10_000);
  await at("till-order-number").waitFor();
  const first = await papers(1);
  assert.equal(await at("till-order-number").innerText(), "POS-K7M2-1001");
  assert.equal(first.code, "K7M2-1001");
  assert.equal(first.alone, "true", "nothing of the screen is printed with it");
  assert.match(first.page, /^@page \{ size: 58mm \d+mm; margin: 0 \}$/);
  const written = [
    ...["بيت الخزف", "الكرادة، بغداد", "07705550142", "كوب خزف أزرق", "٦٬٠٠٠ د.ع", "١٠٬٠٠٠"],
    ...["٤٬٠٠٠", "كاشير الواجهة", "الإرجاع خلال ٧ أيام مع هذا الوصل", "POS-K7M2-1001"],
  ];
  for (const words of written) assert.ok(first.text.includes(words), `${words}\n${first.text}`);
  // As the printer lays it: the paper fills the page, and nothing falls outside the roll.
  await page.emulateMedia({ media: "print" });
  const paper = await page.evaluate(() => {
    const box = document.querySelector("[data-print-root] .cq-paper");
    const inside = [...box.querySelectorAll("*")].map((one) => one.getBoundingClientRect());
    const outer = box.getBoundingClientRect();
    const out = inside.filter((one) => one.left < outer.left - 1 || one.right > outer.right + 1);
    const picture = box.querySelector("img")?.naturalWidth;
    return { width: outer.width, out: out.length, picture, seen: box.checkVisibility() };
  });
  assert.deepEqual(paper, { width: paper.width, out: 0, picture: 200, seen: true });
  assert.ok(Math.abs(paper.width - (58 * 96) / 25.4) < 1, `58 mm wide: ${paper.width}`);
  await page.emulateMedia({ media: null });
  await at("till-print-receipt").click();
  assert.equal((await papers(2)).text, first.text, "a second copy is the first again");

  // ── 3. no connection ─────────────────────────────────────────────────────
  await at("till-new-sale").click();
  await context.setOffline(true);
  await sell(6000);
  await at("till-kept-number").waitFor();
  assert.equal(await at("till-kept-number").innerText(), "POS-K7M2-1002");
  const offline = await papers(3);
  assert.equal(offline.code, "K7M2-1002");
  await at("till-new-sale").click();

  // ── 4. the page is opened again with no connection ───────────────────────
  await page.reload();
  await at(`till-add-${cupId}`).waitFor();
  await sell(6000);
  await at("till-kept-number").waitFor();
  const reopened = await papers(1);
  assert.equal(reopened.code, "K7M2-1003", "the count goes on");
  assert.ok(reopened.text.includes("بيت الخزف"), reopened.text);
  assert.match(reopened.page, /size: 58mm/);
  assert.equal(await page.evaluate(() => document.querySelectorAll(".cq-paper img").length), 1);
  await at("till-new-sale").click();
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  const numbers = async () => {
    const orders = await prisma.storeOrder.findMany({
      where: { storeId: store.id },
      orderBy: { orderNumber: "asc" },
    });
    return orders.map((order) => order.orderNumber).join(" ");
  };
  for (let tries = 0; (await numbers()).split(" ").length < 3 && tries < 60; tries += 1)
    await page.waitForTimeout(250);
  assert.equal(await numbers(), "POS-K7M2-1001 POS-K7M2-1002 POS-K7M2-1003", "as printed");

  // ── 5. a second copy, later ──────────────────────────────────────────────
  await at("till-queue-counters").click();
  await page.locator('[data-testid^="till-queue-print-"]').last().click();
  assert.equal((await papers(2)).code, "K7M2-1001", "the oldest sale is last in the list");

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ suite: "till-receipt-browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
