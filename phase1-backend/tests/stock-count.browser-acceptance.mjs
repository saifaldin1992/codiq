/**
 * ق-534 — the merchant counts his shelf from the phone.
 *
 *   1. From the stock table he starts a count of one category. No number of Codiq's is shown.
 *   2. The camera reads a printed code and opens that product's box; a camera that is not allowed
 *      says what to do.
 *   3. What he wrote is there after he closes the page and opens it on another device.
 *   4. The difference shows what Codiq held and what he counted; he chooses why. Going back to
 *      count again loses nothing.
 *   5. He agrees: the stock is corrected and the movements say why. A line held by open orders is
 *      left and named. The report is offered.
 *   6. A cancelled count asks first. An employee who changes the stock counts too.
 *   7. ق-555: on a slow line the last number he wrote is in the list he agrees to; one the server
 *      did not take keeps him on the page.
 *
 * Run: pnpm stock-count:browser
 */
import assert from "node:assert/strict";
import { code128 } from "../../client/src/components/till-paper/code128.ts";
import { handsOn, merchantOnPhone, signInMerchantOnPage } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { orderStaffOnPage, sellLines } from "./helpers/order-staff.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `count${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3398, dbUrl });

/** The camera sees a label with this code printed on it. */
function cameraOn({ widths, code }) {
  const label = document.createElement("canvas");
  Object.assign(label, { width: 1280, height: 960 });
  const pen = label.getContext("2d");
  const draw = () => {
    pen.fillStyle = "#e8e8e8";
    pen.fillRect(0, 0, 1280, 960);
    const bar = Math.floor(1000 / widths.reduce((sum, width) => sum + width, 0));
    let at = 140;
    widths.forEach((width, index) => {
      pen.fillStyle = index % 2 ? "#e8e8e8" : "#111111";
      pen.fillRect(at, 330, width * bar, 300);
      at += width * bar;
    });
    pen.fillStyle = "#111111";
    pen.fillText(code, 560, 660);
    requestAnimationFrame(draw);
  };
  draw();
  navigator.mediaDevices.getUserMedia = async () => label.captureStream(15);
}

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;
  const { press, shot } = handsOn(page);
  const shelf = async (name) =>
    prisma.productCategory.create({ data: { storeId: store.id, name, normalizedName: name } });
  const clothes = await shelf("ملابس");
  const scents = await shelf("عطور");
  const add = async (name, sku, stockQuantity, category) => {
    const one = { sku, name, priceIqd: 25000, stockQuantity, categoryId: category.id };
    const product = await prisma.product.create({ data: { storeId: store.id, ...one } });
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { productId: product.id },
    });
    return { product, id: variant.id };
  };
  const shirt = await add("قميص كتان", "SHIRT-1", 9, clothes);
  const dress = await add("فستان صيفي", "DRESS-2", 5, clothes);
  const jeans = await add("بنطلون جينز", "JEANS-3", 8, clothes);
  await add("عطر ليالي", "SCENT-4", 7, scents);
  const held = [{ product: dress.product, variantId: dress.id, quantity: 4, unitPriceIqd: 25000 }];
  const facts = { storeId: store.id, orderNumber: "1001", status: "processing" };
  const order = await sellLines(prisma, facts, held);
  await prisma.inventoryReservation.create({
    data: {
      ...{ storeId: store.id, orderId: order.id, productId: dress.product.id },
      ...{ variantId: dress.id, quantity: 4, status: "active" },
    },
  });
  const stock = async (one) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id: one.id } })).stockQuantity;
  const desk = `${base}/merchant/stores/${runId}/dashboard/products`;
  const line = (sku, on = page) => on.getByTestId(`count-line-${sku}`);
  const box = (sku, on = page) => line(sku, on).getByRole("textbox");
  const count = async (sku, typed, on = page) => {
    await box(sku, on).fill(typed);
    await box(sku, on).press("Enter");
    await line(sku, on).getByText("حُفظ").waitFor();
  };

  // ── 1. ───────────────────────────────────────────────────────────────────
  await page.goto(`${desk}/inventory`);
  await page.getByRole("link", { name: "ابدأ جرداً" }).click();
  await page.waitForURL("**/products/count");
  await page.getByLabel("ماذا تعد؟").selectOption({ label: "ملابس" });
  await press("ابدأ الجرد");
  await line("SHIRT-1").waitFor();
  assert.equal(await page.getByRole("listitem").filter({ hasText: "عددته" }).count(), 3);
  assert.equal(await line("SCENT-4").count(), 0, "another category is not in it");
  assert.equal(await box("SHIRT-1").inputValue(), "", "he does not see Codiq's number");
  assert.ok(await page.getByRole("button", { name: "شاهد الفرق" }).isDisabled());

  // ── 2. ───────────────────────────────────────────────────────────────────
  await page.evaluate(() => {
    navigator.mediaDevices ??= {};
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("no", "NotAllowedError"));
  });
  await press("امسح الرمز بالكاميرا");
  await page.getByText("لم يسمح هاتفك بفتح الكاميرا").waitFor();
  await press("أغلق الكاميرا");
  await page.evaluate(cameraOn, { widths: code128("JEANS-3"), code: "JEANS-3" });
  await press("امسح الرمز بالكاميرا");
  await line("SHIRT-1").waitFor({ state: "detached" });
  await page.waitForFunction(() =>
    document.activeElement?.getAttribute("aria-label")?.includes("جينز")
  );
  assert.equal(await page.getByTestId("camera-scan").count(), 0, "the camera is closed");
  await count("JEANS-3", "6");
  await page.getByLabel("ابحث بالاسم أو الرمز").fill("");
  await count("SHIRT-1", "9");
  await page.getByTestId("count-progress").getByText("2 من 3").waitFor();
  await box("DRESS-2").fill("خمسة");
  await box("DRESS-2").press("Enter");
  await line("DRESS-2").getByText("اكتب عدداً صحيحاً").waitFor();
  await shot("count-phone");

  // ── 3. ───────────────────────────────────────────────────────────────────
  const other = await (
    await browser.newContext({ viewport: { width: 1280, height: 900 } })
  ).newPage();
  await signInMerchantOnPage(other, base, opened.email, opened.password);
  await other.goto(`${desk}/count`);
  await line("JEANS-3", other).waitFor();
  assert.deepEqual(
    [await box("JEANS-3", other).inputValue(), await box("SHIRT-1", other).inputValue()],
    ["6", "9"]
  );
  await other.getByRole("button", { name: "لم يُعدّ بعد" }).click();
  await line("SHIRT-1", other).waitFor({ state: "detached" });
  await count("DRESS-2", "2", other);

  // ── 4. ───────────────────────────────────────────────────────────────────
  await page.reload();
  await press("شاهد الفرق");
  await page.getByRole("heading", { name: "الأصناف المختلفة: 2" }).waitFor();
  const gap = (sku) => page.getByTestId(`count-gap-${sku}`);
  await gap("JEANS-3").getByText("في كودك 8، وعددت 6").waitFor();
  await gap("JEANS-3").getByText("ناقص 2").waitFor();
  const saved = page.waitForResponse((answer) => answer.url().endsWith("/reason"));
  await gap("JEANS-3").getByLabel("السبب").selectOption({ label: "تالف" });
  assert.equal((await saved).status(), 204);
  await shot("count-gaps-phone");
  await press("ارجع إلى العد");
  await line("JEANS-3").waitFor();
  assert.equal(await box("JEANS-3").inputValue(), "6");
  assert.deepEqual([await stock(jeans), await stock(dress)], [8, 5], "nothing before he agrees");

  // ── 5. ───────────────────────────────────────────────────────────────────
  await press("شاهد الفرق");
  await press("وافق وصحّح المخزون");
  await page.getByText("صُحّح ما عددته إلا المكتوب في الأسفل.").waitFor();
  assert.deepEqual([await stock(jeans), await stock(dress), await stock(shirt)], [6, 5, 9]);
  const left = page.getByTestId("count-left");
  await left.getByText("فستان صيفي").waitFor();
  assert.equal(await left.getByText("بنطلون جينز").count(), 0);
  const report = await page.getByTestId("count-report").innerText();
  assert.match(report, /عُدّ\s*3 أصناف\s*طابق\s*1\s*ناقص\s*5 قطع\s*زائد\s*لا شيء/);
  await shot("count-done-phone");
  const file = page.getByRole("link", { name: "نزّل التقرير" });
  const answer = await page.request.get(new URL(await file.getAttribute("href"), base).href);
  assert.ok(answer.ok() && answer.headers()["content-type"].includes("spreadsheet"));
  await other.goto(`${desk}/movements`);
  await other.getByText("تصحيح بعد الجرد: تالف").waitFor();

  // ── 6. ───────────────────────────────────────────────────────────────────
  await press("جرد جديد");
  await press("ابدأ الجرد");
  await page.getByTestId("count-progress").getByText("0 من 4").waitFor();
  await press("ألغِ الجرد");
  await page.getByTestId("confirm-cancel").click();
  await line("SCENT-4").waitFor();
  await other.goto(`${desk}/count`);
  await line("SCENT-4", other).waitFor();
  await handsOn(other).shot("count-desktop");
  await press("ألغِ الجرد");
  await page.getByTestId("confirm-accept").click();
  await page.getByLabel("ماذا تعد؟").waitFor();
  assert.equal(await stock(jeans), 6);
  const his = await opened.browser.newPage();
  await orderStaffOnPage(his, base, { slug: runId, merchant: opened, testId: runId });
  await his.goto(`${base}/staff/stores/${runId}/dashboard/inventory`);
  await his.getByRole("link", { name: "ابدأ جرداً" }).click();
  await his.getByRole("button", { name: "ابدأ الجرد" }).click();
  await count("SCENT-4", "7", his);

  // ── 7. ───────────────────────────────────────────────────────────────────
  await page.reload();
  await count("JEANS-3", "4");
  const toLine = "**/inventory/counts/*/lines/*";
  const slow = async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  };
  await page.route(toLine, slow);
  await box("SHIRT-1").fill("3");
  await press("شاهد الفرق");
  await page.getByRole("heading", { name: /الأصناف المختلفة/ }).waitFor();
  await gap("JEANS-3").waitFor();
  await gap("SHIRT-1").waitFor({ timeout: 3000 });
  assert.match(await page.getByRole("heading", { name: /الأصناف المختلفة/ }).innerText(), /2/);
  await press("ارجع إلى العد");
  await page.unroute(toLine, slow);
  await page.route(toLine, (route) => route.abort());
  await box("SHIRT-1").fill("1");
  await press("شاهد الفرق");
  await line("SHIRT-1").getByRole("alert").waitFor();
  assert.equal(await box("SHIRT-1").inputValue(), "1", "he is still beside it");
  opened.errors.splice(0); // the request cut off above is told to the console
  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "stock-count-browser", ok: true }));
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
