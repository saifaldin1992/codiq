/**
 * ق-523 — a whole day at the counter, in a real browser: selling, selling without a connection with
 * the receipt printed, a return, then the close, whose drawer and goods are what really happened.
 *
 *   1. Two sales, one of them without a connection, and one piece back.
 *   2. A sale still waiting to be sent keeps the day open; the drawer is counted meanwhile.
 *   3. The cashier counts before seeing what should be there; a difference asks for its reason.
 *   4. The report is printed, and equals the sales and the stock in the database.
 *   5. The next day begins with what was counted, and closes even.
 *   6. The merchant sees each day: open, short, even.
 *
 * Run: pnpm till-day:browser
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { shopCounter } from "./helpers/shop-counter.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `day${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3385, dbUrl });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const counter = await shopCounter(prisma, base, runId);
  browser = counter.browser;
  const { page, store, errors, cup, plate, stock, at, scan, till } = counter;
  const context = page.context();
  const printed = async (count) => {
    await page.waitForFunction((many) => window.papers.length === many, count);
    return (await page.evaluate(() => window.papers)).at(-1);
  };
  /** Rings up one of each code and takes the exact money. */
  const sell = async (codes, received, discount) => {
    for (const code of codes) await scan(code);
    if (discount) await at("till-discount").fill(String(discount));
    await page.keyboard.press("F2");
    await at("till-received").fill(String(received));
    await at("till-confirm").click();
  };

  // ── 1. the day ───────────────────────────────────────────────────────────
  await page.goto(till);
  await at(`till-add-${cup}`).waitFor();
  await sell(["CUP", "PLATE"], 20_000, 1000);
  await at("till-order-number").waitFor();
  const number = await at("till-order-number").innerText();
  await at("till-new-sale").click();
  await context.setOffline(true);
  await sell(["PLATE"], 15_000);
  const offlineNumber = await at("till-kept-number").innerText();
  await at("till-print-receipt").click();
  assert.ok((await printed(1)).includes(offlineNumber), "the receipt prints without a connection");
  await at("till-new-sale").click();
  await at("till-close-day").click();
  await at("till-close-offline").getByText("إغلاق اليوم يحتاج نت").waitFor();
  await page.keyboard.press("Escape");
  await context.setOffline(false);
  await at("till-queue-counters").getByText("٢").waitFor();
  assert.equal(await stock(plate), 8, "the sale made without a connection arrived");
  await at("till-return").click();
  await at("return-number").fill(number);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "زد كوب خزف أزرق" }).click();
  await at("return-why-changed_mind").click();
  await at("return-do").click();
  await at("return-done").waitFor();
  assert.match(await at("return-given").innerText(), /٥٬٧٥٠/);
  await at("desk-back").click();

  // ── 2. a sale that has not arrived ───────────────────────────────────────
  const tickets = (url) => url.pathname.endsWith("/pos/tickets");
  await page.route(tickets, (route) => route.abort());
  await at(`till-add-${cup}`).waitFor();
  await sell(["CUP"], 6000);
  await at("till-kept-number").waitFor();
  await at("till-new-sale").click();
  await at("till-close-day").click();
  await page.getByRole("button", { name: "حاول الآن" }).click();
  await at("day-waiting").getByText("بيعة واحدة لم تصل بعد").waitFor();
  await at("day-opening").waitFor();
  assert.equal(await at("day-compare").isDisabled(), true, "the first day asks what it began with");
  await at("day-opening").fill("٥٠٠٠٠");
  await at("day-taken").fill("20000");
  await at("day-note-50000").fill("1");
  await at("day-note-10000").fill("٢");
  await at("day-note-250").fill("1");
  await at("day-sum").getByText("٧٠٬٢٥٠").waitFor();
  assert.equal(await at("day-money").count(), 0, "nothing expected is shown before the count");
  await at("day-compare").click();
  await at("day-money").getByText("٥٩٬٢٥٠").waitFor();
  assert.equal(await at("day-close").isDisabled(), true, "a sale is still on its way");

  // ── 3. it arrives; the drawer is compared again ──────────────────────────
  await page.unroute(tickets);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await at("day-waiting").waitFor({ state: "detached" });
  await at("day-compare").click();
  // 50,000 + 20,000 + 15,000 + 6,000 − 5,750 − 20,000
  await at("day-money").getByText("٦٥٬٢٥٠").waitFor();
  await at("day-result").getByText("زائد ٥٬٠٠٠").waitFor();
  await at("day-note-10000").fill("1");
  await at("day-note-1000").fill("4");
  await at("day-result").getByText("ناقص ١٬٠٠٠").waitFor();
  assert.equal(await at("day-close").isDisabled(), true, "a difference asks for its reason");
  await at("day-reason").fill("خطأ في الباقي");
  await at("day-close").click();
  await at("day-done").waitFor();

  // ── 4. the report is what happened ───────────────────────────────────────
  assert.deepEqual([await stock(cup), await stock(plate)], [9, 8]);
  const lost = 20 - 9 - 8;
  const close = await prisma.posDayClose.findFirstOrThrow({ where: { storeId: store.id } });
  assert.equal(close.piecesSold - close.piecesShort - close.piecesBack, lost);
  assert.deepEqual([close.salesCount, close.salesIqd, close.refundsIqd], [3, 41_000n, 5750n]);
  assert.match(await at("day-goods").innerText(), /نقص من المخزون\s*٣/);
  await at("day-print").click();
  const report = await printed(2);
  for (const words of ["تقرير اليوم", "ناقص ١٬٠٠٠", "خطأ في الباقي", "٦٤٬٢٥٠", "كاشير الواجهة"])
    assert.ok(report.includes(words), `${words}\n${report}`);

  // ── 5. the next day ──────────────────────────────────────────────────────
  await at("day-new").click();
  await at(`till-add-${cup}`).waitFor();
  await sell(["CUP"], 6000);
  await at("till-order-number").waitFor();
  await at("till-new-sale").click();
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard/settings/pos`);
  await at("day-open").getByText("كاشير الواجهة").waitFor();
  await page.goto(`${till}/close`);
  await at("day-note-50000").fill("1");
  await at("day-note-10000").fill("2");
  await at("day-note-250").fill("1");
  await at("day-compare").click();
  await at("day-result").getByText("الصندوق مطابق").waitFor();
  assert.equal(await at("day-opening").count(), 0, "it began with what was counted");
  await at("day-close").click();
  await at("day-done").waitFor();

  // ── 6. what the merchant sees ────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard/settings/pos`);
  const days = at("day-closed");
  await days.first().waitFor();
  assert.equal(await at("day-open").count(), 0);
  assert.match(await days.nth(0).innerText(), /مطابق/);
  assert.match(await days.nth(1).innerText(), /ناقص ١٬٠٠٠/);
  await days.nth(1).locator("summary").click();
  await days.nth(1).getByText("السبب: خطأ في الباقي").waitFor();
  await days.nth(1).getByText("٦٥٬٢٥٠").waitFor();

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ suite: "till-day-browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
