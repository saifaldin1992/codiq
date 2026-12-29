/**
 * ق-491, ق-492 — the controls of an Arabic screen, on a phone of 360 and on a desktop:
 *   • a switch's knob stays inside its track, on and off;
 *   • a store's slider keeps its arrows off the picture, «next» is on the left and brings the next
 *     one, and so does the keyboard's left arrow; the product rail the same;
 *   • the moving announcement leaves no empty side at any moment, however short the sentence;
 *   • the phone menu's close button stands clear of the store's name;
 *   • a question before an act that cannot be taken back waits on «إلغاء», so Enter does nothing;
 *   • a day and a file are written in Arabic in their fields, and a field shows that it is active;
 *   • a number typed ١٢٣ is taken and shows 123, held to its limits in Arabic (ق-567).
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";
import {
  merchantWithStore,
  phoneBrowser,
  signInMerchantOnPage,
} from "./helpers/browser-session.mjs";

const port = 3327;
const base = `http://127.0.0.1:${port}`;
const runId = `ctl${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web } = startWebServer({ port, dbUrl });
const PHONE = { width: 360, height: 740 };
const DESK = { width: 1280, height: 900 };
let browser;

const boxOf = (locator) =>
  locator.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { left, right, top, bottom };
  });
const apart = (one, other) =>
  one.right <= other.left ||
  other.right <= one.left ||
  one.bottom <= other.top ||
  other.bottom <= one.top;

/** Everything the store's front page can show: two pictures, a rail of six, one short sentence. */
async function furnish(store) {
  await prisma.store.update({
    where: { id: store.id },
    data: { announcementEnabled: true, announcementText: "توصيل مجاني" },
  });
  for (const at of [1, 2])
    await prisma.storeBanner.create({
      data: {
        storeId: store.id,
        objectKey: `${runId}/banner-${at}.png`,
        contentType: "image/png",
        byteSize: 1,
        sortOrder: at,
        altText: `صورة ${at}`,
      },
    });
  for (const at of [1, 2, 3, 4, 5, 6])
    await prisma.product.create({
      data: {
        storeId: store.id,
        sku: `${runId}-${at}`,
        name: `منتج ${at}`,
        priceIqd: 10_000,
        stockQuantity: 9,
      },
    });
}

/** The knob inside its track, before and after a press. */
async function checkSwitches(page, path) {
  await page.goto(`${base}${path}`);
  await page.getByRole("switch").first().waitFor();
  const outside = () =>
    page.getByRole("switch").evaluateAll((all) =>
      all
        .filter((one) => {
          const track = one.getBoundingClientRect();
          const knob = one.firstElementChild.getBoundingClientRect();
          return knob.left < track.left - 0.5 || knob.right > track.right + 0.5;
        })
        .map((one) => `${one.getAttribute("aria-label")}: ${one.getAttribute("aria-checked")}`)
    );
  assert.deepEqual(await outside(), [], `${path}: a knob is outside its track`);
  await page.getByRole("switch").first().click();
  await page.waitForTimeout(400);
  assert.deepEqual(await outside(), [], `${path}: a knob is outside its track after a press`);
}

async function checkMenu(page) {
  await page.getByTestId("storefront-menu").click();
  const menu = page.getByRole("dialog");
  await menu.waitFor();
  await page.waitForTimeout(600);
  const close = await boxOf(menu.getByRole("button", { name: "إغلاق" }));
  const title = await menu.getByRole("heading").evaluate((heading) => {
    const range = document.createRange(); // the logo and the name, not the empty line beside them
    range.selectNodeContents(heading);
    const { left, right, top, bottom } = range.getBoundingClientRect();
    return { left, right, top, bottom };
  });
  assert.ok(apart(close, title), "the close button is on the store's logo or name");
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "detached" });
}

/** The slide in the middle of the slider, by its picture's words. */
const shownSlide = (hero) =>
  hero.locator("img").evaluateAll((all) => {
    const middle = innerWidth / 2;
    const shown = all.find((img) => {
      const box = img.getBoundingClientRect();
      return box.left < middle && box.right > middle;
    });
    return shown?.alt;
  });

async function checkSlider(page) {
  const hero = page.getByTestId("storefront-hero");
  const next = hero.getByRole("button", { name: "الشريحة التالية" });
  const previous = hero.getByRole("button", { name: "الشريحة السابقة" });
  const picture = await boxOf(hero.locator("[data-slot=carousel-content]"));
  for (const arrow of [next, previous])
    assert.ok(apart(await boxOf(arrow), picture), "an arrow stands on the picture");
  assert.ok(
    (await boxOf(next)).right <= (await boxOf(previous)).left,
    "«next» is on the left of «previous»"
  );
  await next.focus(); // the slider rests while a person is in it
  assert.equal(await shownSlide(hero), "صورة 1");
  await next.click();
  await page.waitForTimeout(700);
  assert.equal(await shownSlide(hero), "صورة 2", "«next» brings the second picture");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(700);
  assert.equal(await shownSlide(hero), "صورة 1", "the right arrow goes back in Arabic");
}

/** At five moments of its round, the moving line covers the strip from side to side. */
async function checkAnnouncement(page) {
  const gaps = await page.getByTestId("storefront-announcement").evaluate((strip) => {
    const window = strip.querySelector(".cq-marquee").getBoundingClientRect();
    const track = strip.querySelector(".cq-marquee__track");
    const [moving] = track.getAnimations();
    moving.pause();
    const round = moving.effect.getComputedTiming().duration;
    return [0, 0.25, 0.5, 0.75, 0.999].flatMap((part) => {
      moving.currentTime = round * part;
      const line = track.getBoundingClientRect();
      const bare = [window.right - line.right, line.left - window.left].map(Math.round);
      return bare.some((gap) => gap > 0) ? [`${part}: right ${bare[0]}, left ${bare[1]}`] : [];
    });
  });
  assert.deepEqual(gaps, [], "the moving line leaves a side of the strip empty");
}

async function checkRail(page) {
  const rail = page.getByTestId("home-rail-newest");
  const next = rail.getByRole("button", { name: "الشريحة التالية" });
  const previous = rail.getByRole("button", { name: "الشريحة السابقة" });
  await next.scrollIntoViewIfNeeded();
  assert.ok(
    (await boxOf(next)).right <= (await boxOf(previous)).left,
    "the rail's «next» is on the left"
  );
  assert.equal(await previous.isDisabled(), true, "nothing before the first product");
  const first = rail.locator("[data-slot=carousel-item]").first();
  const before = (await boxOf(first)).right;
  await next.click();
  await page.waitForTimeout(700);
  assert.ok((await boxOf(first)).right > before + 50, "«next» moves the products to the right");
  assert.equal(await previous.isDisabled(), false);
}

/** The question waits on «إلغاء»; Enter leaves everything as it was. */
async function checkQuestion(page, slug) {
  const name = "شركة $& الاختبار";
  await prisma.storeCourier.create({ data: { store: { connect: { slug } }, name } });
  await page.goto(`${base}/merchant/stores/${slug}/dashboard/settings/couriers`);
  await page
    .getByRole("button", { name: /حذف|إزالة/ })
    .first()
    .click();
  const question = page.getByTestId("confirm-dialog");
  await question.waitFor();
  assert.ok((await question.textContent()).includes(`«${name}»`), "the question names the thing");
  await page.waitForTimeout(300);
  const held = await page.evaluate(() => document.activeElement?.getAttribute("data-testid"));
  assert.equal(held, "confirm-cancel", "a delete question waits on «إلغاء»");
  await page.keyboard.press("Enter");
  await question.waitFor({ state: "detached" });
  assert.equal(await prisma.storeCourier.count({ where: { store: { slug } } }), 1, "Enter deleted");
}

/** What a day field and a file field say, whatever language the browser speaks. */
async function checkFields(page, slug) {
  await page.goto(`${base}/merchant/stores/${slug}/dashboard/marketing/coupons`);
  const day = page.locator('input[type="date"]').first();
  await day.waitFor();
  const shown = () => day.evaluate((input) => input.parentElement.textContent.trim());
  assert.match(await shown(), /^[؀-ۿ ]+$/, "an empty day field asks in Arabic");
  await day.fill("2031-03-09");
  assert.match(await shown(), /9.*آذار.*2031/, "the chosen day is written in Arabic");
  assert.equal(await day.evaluate((input) => getComputedStyle(input).color), "rgba(0, 0, 0, 0)");

  await page.goto(`${base}/merchant/stores/${slug}/dashboard/products/import-export`);
  const file = page.getByTestId("csv-file-input");
  await file.waitFor();
  const said = () => file.evaluate((input) => input.parentElement.textContent.trim());
  assert.equal(await said(), "اختيار ملف");
  assert.equal(await file.evaluate((input) => getComputedStyle(input).opacity), "0");
  await file.setInputFiles({ name: "منتجات.csv", mimeType: "text/csv", buffer: Buffer.from("a") });
  assert.match(await said(), /منتجات\.csv/, "the chosen file is named");
}

/** What a keyboard of ١٢٣ writes in a box for numbers, and what the store keeps of it. */
async function checkNumbers(page, store) {
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard/marketing/coupons`);
  const percent = page.getByLabel("نسبة الخصم (من 1 إلى 100)");
  await percent.fill("");
  await percent.pressSequentially("١٥");
  assert.equal(await percent.inputValue(), "15");
  await percent.evaluate((box) => box.setSelectionRange(1, 1));
  await page.keyboard.type("٠");
  const place = percent.evaluate((box) => [box.value, box.selectionStart]);
  assert.deepEqual(await place, ["105", 2], "he goes on writing where he was");
  const told = () => percent.evaluate((box) => box.validationMessage);
  assert.equal(await told(), "أكبر رقم هنا 100.");
  await page.keyboard.press("ArrowDown");
  assert.deepEqual([await percent.inputValue(), await told()], ["100", ""], "the down key");
  await percent.fill("٢.٥");
  assert.equal(await told(), "اكتب رقماً صحيحاً بلا كسور.");
  await percent.fill("۲۵");
  await page.getByLabel("الحد الأدنى للطلب (د.ع)").fill("٢٥٬٠٠٠");
  await page.getByTestId("coupon-code-input").fill("NUMBERS");
  await page.getByTestId("coupon-submit").click();
  await page.getByText("NUMBERS").first().waitFor();
  const kept = await prisma.coupon.findFirstOrThrow({ where: { storeId: store.id } });
  assert.deepEqual([kept.percentOff, kept.minSubtotalIqd], [25, 25_000]);
}

/** The market's search box looks different while it is being written in. */
async function checkActiveField(page) {
  await page.goto(`${base}/market`);
  const input = page.getByTestId("market-search-input");
  await input.waitFor();
  const look = () =>
    input.evaluate(async (field) => {
      await Promise.allSettled(document.getAnimations().map((one) => one.finished));
      const { borderColor, boxShadow } = getComputedStyle(field.closest("label"));
      return `${borderColor} ${boxShadow}`;
    });
  const resting = await look();
  await input.focus();
  assert.notEqual(await look(), resting, "the active search box looks like the others");
}

try {
  await waitUntilUp(`${base}/api/health`);
  const merchant = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const { slug } = merchant.store;
  await furnish(merchant.store);
  browser = (await phoneBrowser()).browser;
  const open = async (viewport) => {
    const page = await (await browser.newContext({ viewport, locale: "en-US" })).newPage();
    page.setDefaultTimeout(10_000);
    return page;
  };

  const failures = [];
  const step = async (name, run) => {
    try {
      await run();
    } catch (error) {
      failures.push(`${name}: ${String(error.message).split("\n")[0]}`);
    }
  };

  const shopper = await open(PHONE);
  await shopper.goto(`${base}/store/${slug}`);
  await shopper.getByTestId("storefront-hero").waitFor();
  await step("menu", () => checkMenu(shopper));
  await step("slider", () => checkSlider(shopper));
  await step("announcement 360", () => checkAnnouncement(shopper));
  const desk = await open(DESK);
  await desk.goto(`${base}/store/${slug}`);
  await desk.getByTestId("storefront-hero").waitFor();
  await step("announcement 1280", () => checkAnnouncement(desk));
  await step("rail", () => checkRail(desk));
  await step("active field", () => checkActiveField(shopper));

  const page = await open(PHONE);
  await signInMerchantOnPage(page, base, merchant.email, merchant.password);
  const inStore = (section) => `/merchant/stores/${slug}/dashboard/${section}`;
  for (const section of ["settings/storefront", "settings/payments"])
    await step(section, () => checkSwitches(page, inStore(section)));
  await step("question", () => checkQuestion(page, slug));
  await step("fields", () => checkFields(page, slug));
  await step("numbers", () => checkNumbers(page, merchant.store));

  assert.deepEqual(failures, []);
  console.log(JSON.stringify({ suite: "arabic-controls", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
