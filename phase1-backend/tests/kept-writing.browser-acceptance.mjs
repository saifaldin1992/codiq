/**
 * ق-480 — what a person wrote stays until it is saved, and a refused save says why.
 *
 * Each form is filled, the network is cut at the moment of saving, and the writing is still there
 * with the reason beside it; back online, the same button saves it.
 *
 *   merchant: the storefront's pages and sections (also while another card is saved), the store's
 *   status and its badge, the invoice, the ad pixels, a ticket's reply, the market profile, a
 *   category, a coupon, the points programme;
 *   owner: a help answer with the support contacts, a help section, a campaign's hour and days,
 *   the legal text, the wheel's weights, a store's message caps.
 *
 * A form whose saved values could not be read is not shown empty: the reason, and «أعد المحاولة».
 *
 * Run: pnpm kept-writing:browser
 */
import assert from "node:assert/strict";
import { merchantDesk, registerOwner, signInPage } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `kept${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({
  port: 3372,
  dbUrl,
  env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const SHOTS = process.env.SHOTS;
const day = 24 * 60 * 60 * 1000;
/** An hour of the campaign, as it is typed. */
const hour = (at) => `${new Date(Date.now() + 20 * day).toISOString().slice(0, 10)}T${at}:00`;
const OFFLINE = /لا اتصال\. تحقّق من الإنترنت/;

/** The helpers of one signed-in page. `steps` run in order; a failed one names itself. */
function desk(page, home) {
  page.setDefaultTimeout(6000);
  const id = (testId) => page.getByTestId(testId);
  return {
    page,
    id,
    open: (path) => page.goto(`${home}${path}`),
    shot: (name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null),
    /** The network goes down for these requests while `work` runs. */
    async cut(url, method, work) {
      const drop = (route) =>
        route.request().method() === method ? route.abort() : route.fallback();
      await page.route(url, drop);
      await work();
      await page.unroute(url, drop);
    },
    /** `press` is refused by the network: the reason shows inside `where`. */
    async refused(where, press) {
      const drop = (route) =>
        route.request().method() === "GET" ? route.fallback() : route.abort();
      await page.route("**/api/**", drop);
      await press.click();
      await where.getByRole("alert").filter({ hasText: OFFLINE }).first().waitFor();
      await page.unroute("**/api/**", drop);
    },
    async saved(url, press) {
      const answer = page.waitForResponse(
        (response) => url.test(response.url()) && response.request().method() !== "GET"
      );
      await press.click();
      const response = await answer;
      assert.ok(response.ok(), `${response.url()} → ${response.status()}`);
    },
    async holds(field, value, why) {
      await page.waitForTimeout(150);
      assert.equal(await field.inputValue(), value, why);
    },
  };
}

const failures = [];
async function step(name, work) {
  try {
    await work();
  } catch (error) {
    failures.push(
      `${name}: ${String(error?.message ?? error)
        .split("\n")
        .slice(0, 4)
        .join(" ")}`
    );
  }
}

async function theStorefront({ page, id, open, refused, saved, holds, shot }) {
  await open("/settings/storefront");
  const newest = id("storefront-sections").getByLabel("عنوان أحدث المنتجات");
  await newest.fill("وصل الآن");
  const announcement = id("storefront-announcement");
  await announcement.getByRole("textbox").fill("توصيل مجاني");
  await saved(/\/storefront$/, announcement.getByRole("button", { name: "حفظ" }));
  await holds(newest, "وصل الآن", "another card's save leaves the section's title being written");

  await open("/settings/pages");
  const pages = id("storefront-pages");
  await id("add-custom-page").click();
  const body = pages.getByPlaceholder("اكتب صفحتك هنا");
  await pages.getByPlaceholder("من نحن").fill("من نحن");
  await pages.getByPlaceholder("about-us").fill("about-us");
  await body.fill("نبيع القمصان منذ سنين.");
  const policies = id("storefront-policies");
  const returns = policies.getByRole("textbox").first();
  await returns.fill("الإرجاع خلال أسبوع");
  await refused(pages, pages.getByRole("button", { name: "حفظ الصفحات" }));
  await holds(body, "نبيع القمصان منذ سنين.", "a refused save leaves the page as written");
  await shot("kept-pages");
  await saved(/\/storefront$/, pages.getByRole("button", { name: "حفظ الصفحات" }));
  await holds(returns, "الإرجاع خلال أسبوع", "the pages saved, the policy still being written");
  await page.reload();
  await holds(pages.getByPlaceholder("من نحن"), "من نحن", "the page is saved");
}

async function theStatus({ page, id, open, cut, refused, saved, holds, shot }) {
  await open("/settings/store");
  const badge = async () => (await id("store-status-badge").innerText()).trim();
  await id("store-status-paused").check();
  await id("store-status-message").fill("نعود بعد العيد");
  assert.equal(await badge(), "نشط", "the badge is what is saved, not what is being chosen");
  await refused(id("store-status-panel"), id("store-status-save"));
  assert.equal(await badge(), "نشط", "a refused save changes no badge");
  assert.ok(await id("store-status-paused").isChecked(), "his choice stays");
  await holds(id("store-status-message"), "نعود بعد العيد", "so does his message");
  await shot("kept-status");
  await saved(/\/status$/, id("store-status-save"));
  await id("store-status-notice").waitFor();
  assert.equal(await badge(), "إجازة");

  await cut("**/api/**/status", "GET", async () => {
    await page.reload();
    await id("store-status-panel").getByRole("alert").waitFor();
    assert.equal(await id("store-status-save").count(), 0, "nothing to save over what is unknown");
    assert.equal(await id("store-status-badge").count(), 0, "and no status said");
  });
  await id("store-status-panel").getByRole("button", { name: "أعد المحاولة" }).click();
  await holds(id("store-status-message"), "نعود بعد العيد", "asked again, it is read");
}

/** A form is drawn once its saved values were read. */
async function theUnread({ page, id, open, cut, saved, refused, holds, shot }) {
  const save = page.getByRole("button", { name: "حفظ شكل الفاتورة" });
  // The page's own button; the bar over the page has another while the network is down.
  const retry = page.locator("main").getByRole("button", { name: "أعد المحاولة" });
  const header = page.locator("form").getByRole("textbox").first();
  await open("/settings/invoice");
  await header.fill("شكراً لثقتكم");
  await refused(page.locator("form").filter({ has: save }), save);
  await holds(header, "شكراً لثقتكم", "the invoice keeps what was written");
  await saved(/\/settings\/invoice$/, save);
  await cut("**/api/**/settings/invoice", "GET", async () => {
    await page.reload();
    await page.getByRole("alert").filter({ hasText: OFFLINE }).waitFor();
    assert.equal(await save.count(), 0, "no empty invoice form to save over the store's own");
    await shot("invoice-unread");
  });
  await retry.click();
  await holds(header, "شكراً لثقتكم", "asked again, the store's own choice is back");

  await open("/settings/integrations");
  await id("pixel-meta-input").fill("1234567890123");
  await saved(/\/integrations$/, id("pixels-save"));
  await id("integrations-notice").waitFor();
  await id("pixel-ga4-input").fill("G-ABC123XYZ");
  await page.getByRole("button", { name: "تحديث" }).click();
  await holds(id("pixel-ga4-input"), "G-ABC123XYZ", "«تحديث» takes away nothing half written");
  await cut("**/api/**/integrations", "GET", async () => {
    await page.reload();
    await id("integrations-error").waitFor();
    assert.equal(
      await id("pixels-save").count(),
      0,
      "no empty pixels to save over the store's own"
    );
  });
  await retry.click();
  await holds(id("pixel-meta-input"), "1234567890123", "asked again, they are read");
}

async function theTicket({ page, id, open, refused, saved, holds }, ticketId) {
  await open("/orders/support-tickets");
  await id(`support-ticket-row-${ticketId}`).click();
  const reply = id("support-ticket-reply");
  await reply.fill("نعتذر، نرسل البديل غداً.");
  await saved(/\/status$/, page.getByRole("button", { name: "قيد المعالجة" }));
  await holds(reply, "نعتذر، نرسل البديل غداً.", "marking the ticket sends no reply and wipes none");
  await refused(id("support-ticket-detail"), id("support-ticket-send"));
  await holds(reply, "نعتذر، نرسل البديل غداً.", "a refused reply stays");
  await saved(/\/replies$/, id("support-ticket-send"));
  await holds(reply, "", "a sent one leaves its box");
}

async function theMarketProfile({ page, id, open, refused, saved, holds }) {
  await open("/settings/market");
  await id("market-latitude").fill("33.3");
  await id("market-longitude").fill("44.4");
  // The picture itself is the bucket's business; what comes back is the profile as saved.
  await page.route("**/market-profile/cover", async (route) => {
    const url = route
      .request()
      .url()
      .replace(/\/cover$/, "");
    const answer = await page.request.get(url);
    await route.fulfill({ status: 200, json: await answer.json() });
  });
  await id("market-cover-input").setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: Buffer.from("cover"),
  });
  await id("market-profile-notice").waitFor();
  await holds(id("market-latitude"), "33.3", "the cover's upload leaves the form as written");

  await id("market-latitude").fill("بغداد");
  await id("market-profile-save").click();
  await id("market-profile-error").getByText("الإحداثيّات", { exact: false }).waitFor();
  await holds(id("market-latitude"), "بغداد", "what is no coordinate is named, not dropped");
  await id("market-latitude").fill("٣٣٫٣");
  await id("market-hours-open-1").check();
  await page.getByLabel("إغلاق الاثنين").fill("");
  await id("market-profile-save").click();
  await id("market-profile-error").getByText("الاثنين", { exact: false }).waitFor();
  assert.ok(await id("market-hours-open-1").isChecked(), "a day with half its hours is not closed");
  await page.getByLabel("إغلاق الاثنين").fill("22:00");
  await refused(id("market-profile-panel"), id("market-profile-save"));
  await holds(id("market-longitude"), "44.4", "a refused save keeps the point");
  await saved(/\/market-profile$/, id("market-profile-save"));
  await holds(id("market-latitude"), "33.3", "Arabic digits are the same point");
}

/** A refusal reads as one: an alert beside what was written. */
async function theOldForms({ page, open, refused, holds, id }) {
  await open("/products/categories");
  const name = page.locator("form").first().getByRole("textbox").first();
  await name.fill("قمصان");
  await refused(page.locator("main"), page.getByRole("button", { name: "إضافة التصنيف" }));
  await holds(name, "قمصان", "the category's name stays");

  await open("/marketing/coupons");
  const code = page.locator("form").first().getByRole("textbox").first();
  await code.fill("EID10");
  await refused(page.locator("main"), page.getByRole("button", { name: "إنشاء الكوبون" }));
  await holds(code, "EID10", "the coupon's code stays");

  await open("/settings/loyalty");
  await id("loyalty-earn").fill("5");
  assert.ok(await id("loyalty-save").isEnabled());
  await id("loyalty-earn").fill("");
  assert.ok(await id("loyalty-save").isDisabled(), "an emptied number is not zero points");
}

async function theHelp({ page, id, open, refused, saved, holds, shot }) {
  await open("/market-support");
  await id("market-support-tab-help").click();
  const panel = id("platform-market-support");
  await id("market-support-hours").fill("٩ صباحاً إلى ٥ مساءً");
  await id(`market-support-add-${runId}`).click();
  await id("market-support-question").fill("متى يصل طلبي؟");
  await id("market-support-answer").fill("خلال يومين في بغداد.");
  await refused(panel, id("market-support-article-save"));
  await holds(id("market-support-answer"), "خلال يومين في بغداد.", "the answer stays");
  await shot("kept-answer");
  await saved(/\/help\/articles$/, id("market-support-article-save"));
  await id("market-support-article-form").waitFor({ state: "detached" });
  await page.getByText("متى يصل طلبي؟").waitFor();
  await holds(id("market-support-hours"), "٩ صباحاً إلى ٥ مساءً", "the contacts still being written");
  const section = page.getByPlaceholder("العنوان");
  await section.fill("الدفع");
  await page.getByPlaceholder("الرابط بالإنجليزية، مثل: delivery").fill(`${runId}-pay`);
  await refused(panel, page.getByRole("button", { name: "إضافة", exact: true }));
  await holds(section, "الدفع", "the new section's name stays");
}

async function theCampaign({ id, open, refused, saved, holds }) {
  await open("/market-campaigns");
  await id(`campaign-row-${runId}`).click();
  const days = id("campaign-days");
  await days.getByRole("button", { name: "يوم" }).first().click();
  const dayTitle = days.getByPlaceholder("عنوان اليوم");
  await dayTitle.fill("يوم القمصان");
  await holds(dayTitle, "يوم القمصان", "a day is written");
  await id("slot-starts").fill(hour("10"));
  await id("slot-ends").fill(hour("11"));
  await refused(id("platform-market-campaigns"), id("slot-add"));
  await holds(id("slot-starts"), hour("10"), "the hour stays");
  await saved(/\/slots$/, id("slot-add"));
  await holds(id("slot-starts"), "", "a saved hour leaves its boxes");
  await holds(dayTitle, "يوم القمصان", "the days still being written");
}

async function theLegalText({ page, id, open, holds, shot }) {
  await open("/legal");
  const restore = page.getByRole("button", { name: "استرجاع النص المبدئي" });
  await id("legal-body").fill("شروط كتبتها بنفسي.");
  await restore.click();
  await id("confirm-dialog").waitFor();
  await shot("legal-restore-ask");
  await id("confirm-cancel").click();
  await holds(id("legal-body"), "شروط كتبتها بنفسي.", "he said no: his text stays");
  const publish = id("legal-publish");
  await page.route("**/api/platform/legal/**", (route) => route.abort());
  await publish.click();
  await id("confirm-accept").click();
  await id("platform-legal").getByRole("alert").filter({ hasText: OFFLINE }).waitFor();
  await page.unroute("**/api/platform/legal/**");
  await holds(id("legal-body"), "شروط كتبتها بنفسي.", "a refused publish keeps it too");
  await restore.click();
  await id("confirm-accept").click();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="legal-body"]').value.length > 200
  );
}

async function theWheel({ page, id, open, holds }, prizeId) {
  await open("/market-wheel");
  const row = page.getByLabel("نقاط الفحص", { exact: false }).first();
  await row.fill("");
  await row.blur();
  await holds(row, "40", "an emptied weight is no weight: the saved one is back");
  await id("prize-label").fill("خمسون نقطة");
  await id("prize-points").fill("50");
  await id("prize-weight").fill("");
  await id("prize-add").click();
  await id("market-wheel-admin-error").getByText("وزن الجائزة", { exact: false }).waitFor();
  await holds(id("prize-label"), "خمسون نقطة", "the prize being written stays");
  const prizes = await prisma.wheelPrize.findMany();
  assert.deepEqual(
    prizes.map((prize) => [prize.id, prize.weight]),
    [[prizeId, 40]],
    "nothing was saved as zero"
  );
}

async function theCaps({ page, id, open, refused, holds }) {
  await open("/stores");
  await page.locator("main").getByRole("button", { name: "التوثيق" }).first().click();
  const cap = id("caps-marketingDailyCap");
  await cap.fill("");
  assert.ok(await id("caps-save").isDisabled(), "an emptied cap does not stop the messages");
  await cap.fill("75");
  await refused(id("store-messaging-caps"), id("caps-save"));
  await holds(cap, "75", "the cap stays");
}

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  browser = opened.browser;
  const { store, errors } = opened;
  const customer = await prisma.customer.create({
    data: { storeId: store.id, fullName: "سارة حسن", isGuest: true },
  });
  const order = await prisma.storeOrder.create({
    data: {
      storeId: store.id,
      customerId: customer.id,
      orderNumber: "1001",
      status: "completed",
      source: "storefront",
      customerName: "سارة حسن",
      recipientPhone: "07800000001",
      subtotalIqd: 20000,
      totalIqd: 20000,
    },
  });
  const ticket = await prisma.supportTicket.create({
    data: {
      storeId: store.id,
      orderId: order.id,
      type: "damaged",
      description: "وصل القميص وفيه عيب واضح.",
    },
  });
  await prisma.helpSection.create({ data: { slug: runId, title: "التوصيل" } });
  await prisma.marketCampaign.create({
    data: {
      slug: runId,
      title: "حملة الفحص",
      startsAt: new Date(Date.now() + 10 * day),
      endsAt: new Date(Date.now() + 40 * day),
    },
  });
  const wheel = await prisma.marketWheel.create({
    data: {
      slug: runId,
      title: "عجلة الفحص",
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 30 * day),
      prizes: { create: { label: "نقاط الفحص", kind: "points", weight: 40, points: 10 } },
    },
    include: { prizes: true },
  });
  const ownerEmail = `${runId}.owner@codiq.test`;
  await registerOwner(base, ownerEmail, "OwnerPass123!Strong");
  const ownerPage = await signInPage(browser, base, {
    path: "/platform/login",
    email: ownerEmail,
    password: "OwnerPass123!Strong",
    landing: /\/platform\/dashboard/,
  });
  ownerPage.on("pageerror", (error) => errors.push(`owner: ${error}`));

  // Each form on its own page, a few at a time.
  const merchantHome = `${base}/merchant/stores/${runId}/dashboard`;
  const screens = [
    ["storefront", theStorefront],
    ["status", theStatus],
    ["unread", theUnread],
    ["ticket", (on) => theTicket(on, ticket.id)],
    ["market profile", theMarketProfile],
    ["older forms", theOldForms],
  ].map((entry) => [...entry, opened.page, merchantHome]);
  const owned = [
    ["help", theHelp],
    ["campaign", theCampaign],
    ["legal", theLegalText],
    ["caps", theCaps],
    ["wheel", (on) => theWheel(on, wheel.prizes[0].id)],
  ].map((entry) => [...entry, ownerPage, `${base}/platform/dashboard`]);
  const waiting = [...screens, ...owned];
  const next = async () => {
    for (let entry = waiting.shift(); entry; entry = waiting.shift()) {
      const [name, work, signedIn, home] = entry;
      const page = await signedIn.context().newPage();
      page.on("pageerror", (error) => errors.push(`${name}: ${error}`));
      await step(name, () => work(desk(page, home)));
      await page.close();
    }
  };
  await Promise.all([next(), next(), next()]);
  assert.deepEqual(failures, [], `\n${failures.join("\n")}`);
  assert.deepEqual(errors, [], "no script errors on any screen");
  console.log(JSON.stringify({ suite: "kept-writing", status: "passed" }));
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
