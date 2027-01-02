/**
 * ق-522 — a return at the till, in a real browser:
 *
 *   1. From the sale to the return: the receipt is scanned, a piece is picked, the amount is what
 *      was paid for it after the discount, and the paper of the return says so.
 *   2. The cart left on the till is there when the cashier comes back to it.
 *   3. The rest comes back from the list of the last sales, a damaged piece among it; then the
 *      receipt is closed and takes no more.
 *   4. The order's own page tells both returns.
 *   5. Without a connection the cashier is told why, and what to do.
 *   6. ق-555: «خروج» after a return, or after the day's closing page, is the page he opened the till
 *      from, by one press.
 *
 * Run: pnpm till-return:browser
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { shopCounter } from "./helpers/shop-counter.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `back${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3384, dbUrl });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const counter = await shopCounter(prisma, base, runId);
  browser = counter.browser;
  const { page, store, errors, cup, plate, stock, at, scan, till } = counter;
  const context = page.context();

  // ── 1. sold for 26,000 instead of 27,000, and one cup comes back ─────────
  await page.goto(till);
  await at(`till-add-${cup}`).waitFor();
  await scan("CUP");
  await at(`till-line-qty-${cup}`).fill("2");
  await page.keyboard.press("Enter");
  await scan("PLATE");
  await at("till-discount").fill("1000");
  await page.keyboard.press("F2");
  await at("till-received").fill("26000");
  await at("till-confirm").click();
  await at("till-order-number").waitFor();
  const number = await at("till-order-number").innerText();
  await at("till-new-sale").click();
  // The next customer's cart is open when the first one comes back.
  await scan("PLATE");
  await at("till-return").click();
  await at("return-number").waitFor();
  const scanReceipt = async (code) => {
    await at("return-number").fill(code);
    await page.keyboard.press("Enter");
  };
  await scanReceipt("K7M2-9999");
  await at("return-missing").getByText("K7M2-9999").waitFor();
  await scanReceipt(number.replace("POS-", ""));
  await at("return-receipt").waitFor();
  assert.equal(await at("return-do").isDisabled(), true, "nothing is picked yet");
  await page.getByRole("button", { name: "زد كوب خزف أزرق" }).click();
  await at("return-why-changed_mind").click();
  await at("return-amount").getByText("5,750").waitFor();
  await at("return-do").click();
  await at("return-done").waitFor();
  assert.match(await at("return-given").innerText(), /5,750/);
  assert.equal(await stock(cup), 9);
  await at("return-print").click();
  await page.waitForFunction(() => window.papers.length === 1);
  const [paper] = await page.evaluate(() => window.papers);
  for (const words of ["وصل إرجاع", "كوب خزف أزرق", "− 250", "5,750", number])
    assert.ok(paper.includes(words), `${words}\n${paper}`);

  // ── 2. back to the sale that was open ────────────────────────────────────
  await at("desk-back").click();
  await at(`till-line-qty-${plate}`).waitFor();

  // ── 3. the rest, from the list ───────────────────────────────────────────
  await at("till-return").click();
  await at(`return-sale-${number}`).click();
  await page.getByText("أُرجع منها 1").waitFor();
  await at("return-all").click();
  const plateLine = page.locator('[data-testid^="return-line-"]', { hasText: "صحن تقديم كبير" });
  await plateLine.getByRole("button", { name: "تالف", exact: true }).click();
  await at("return-why-defective").click();
  await at("return-amount").getByText("20,250").waitFor();
  await at("return-do").click();
  await at("return-done").waitFor();
  assert.equal(await stock(cup), 10);
  assert.equal(await stock(plate), 9, "the damaged plate stays off the shelf");
  await at("return-next").click();
  await at(`return-sale-${number}`).getByText("أُرجع كله").waitFor();
  assert.equal(await at(`return-sale-${number}`).isDisabled(), true);
  await scanReceipt(number);
  await at("return-missing").getByText("أُرجع كله من قبل").waitFor();

  // ── 4. the order's own page ──────────────────────────────────────────────
  const order = await prisma.storeOrder.findFirstOrThrow({ where: { storeId: store.id } });
  assert.equal(order.status, "returned");
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard/orders/${order.id}`);
  const told = at("till-returns");
  await told.getByText("1 × صحن تقديم كبير").waitFor();
  assert.equal(await told.getByText("(تالف)").count(), 1);
  assert.equal(await told.locator("li").count(), 2);

  // ── 5. no connection ─────────────────────────────────────────────────────
  await page.goto(till);
  await at("till-return").waitFor();
  await at("till-return").click();
  await at("return-number").waitFor();
  await context.setOffline(true);
  await scanReceipt(number);
  await at("return-offline").waitFor();
  await at("desk-back").click();
  await at("till-return").waitFor();
  await at("till-queue-pill").waitFor();
  await at("till-return").click();
  await at("till-return-offline").getByText("الإرجاع يحتاج نت").waitFor();
  await page.keyboard.press("Escape");
  await at("till-return-offline").waitFor({ state: "detached" });
  await context.setOffline(false);

  // ── 6. ───────────────────────────────────────────────────────────────────
  const dashboard = till.replace("/till", "/dashboard");
  for (const desk of ["till-return", "till-close-day"]) {
    await page.goto(dashboard);
    await page.goto(till);
    await at(`till-add-${cup}`).waitFor();
    if (await at("till-clear-cart").count()) await at("till-clear-cart").click();
    await at(desk).click();
    await at("desk-back").click();
    await at(desk).waitFor();
    await at("till-exit").click();
    await page.waitForURL(dashboard, { timeout: 5000 });
  }

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ suite: "till-return-browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
