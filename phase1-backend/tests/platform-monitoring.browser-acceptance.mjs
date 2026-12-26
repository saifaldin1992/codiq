/**
 * ق-529 in a real browser — the owner's monitoring, with a part of the platform broken on purpose:
 * the orders of two stores refuse to be written, so their shoppers cannot finish a purchase.
 *
 *   1. The home's light is green; then it is red, and so is the dot on «المراقبة» on his phone.
 *   2. The fault is in its place with its two stores; he stops one of them with a reason, and
 *      starts it again.
 *   3. He tells the merchants, a merchant reads it in his dashboard, and he tells them it is over.
 *   4. Wrong sign-ins are listed by account; he stops the member they were tried on.
 *   5. He signs out one device, then every one but his own.
 *   6. He turns an alert's mail off, and it is still off when he comes back.
 *
 * Run: pnpm platform-monitoring:browser
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import {
  merchantWithStore,
  phoneBrowser,
  registerOwner,
  signInMerchantOnPage,
  signInPage,
} from "./helpers/browser-session.mjs";
import { guestPurchase } from "./helpers/guest-purchase.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const run = `watch${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({
  port: 3393,
  dbUrl,
  env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const { registerMerchantDirect } = await import("./helpers/register-merchant.ts");
const { createPasswordHash } = await import("../src/auth/identity.ts");
const DESK = "/platform/dashboard";
const pictures = process.env.CODIQ_TEST_ARTIFACTS_DIR;
const PASSWORD = "OwnerPass123!Strong";
const mend = () =>
  prisma.$executeRawUnsafe("DROP FUNCTION IF EXISTS codiq_test_break_orders() CASCADE");
const clean = async () => {
  await mend();
  await prisma.platformFault.deleteMany();
  await prisma.platformFaultHour.deleteMany();
  await prisma.platformHealthAlert.deleteMany();
  await prisma.platformHeartbeat.deleteMany();
  await prisma.platformBackup.deleteMany();
  await prisma.platformSignInTry.deleteMany();
  await prisma.$executeRawUnsafe("TRUNCATE TABLE notification_outbox CASCADE");
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  const revokedAt = new Date();
  await prisma.platformOwnerSession.updateMany({ data: { revokedAt } });
  await prisma.platformStaffSession.updateMany({ data: { revokedAt } });
};

/** A store that delivers to Baghdad and sells one thing. */
async function shop(tag) {
  const made = await merchantWithStore(prisma, registerMerchantDirect, {
    runId: `${run}-${tag}`,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const { id: storeId } = made.store;
  await prisma.deliveryRate.create({
    data: { storeId, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const goods = { sku: tag, name: "قميص", priceIqd: 20000, stockQuantity: 50 };
  const product = await prisma.product.create({ data: { storeId, ...goods } });
  return { ...made, productId: product.id };
}
let bought = 0;
const buy = ({ store, productId }) => {
  bought += 1;
  const key = `${run}-purchase-${bought}`;
  return guestPurchase({
    ...{ base, prefix: "/api", ip: "10.0.0.1", slug: store.slug, productId, key },
    n: bought + (Date.now() % 1_000_000),
  });
};

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  await clean();
  // A deployed platform is watched from outside, runs its jobs and has a copy of its data.
  const now = new Date();
  for (const kind of ["watch", "jobs"])
    await prisma.platformHeartbeat.upsert({
      where: { kind },
      create: { kind, beatAt: now },
      update: { beatAt: now },
    });
  await prisma.platformBackup.create({ data: { finishedAt: now, bytes: 10n } });
  const first = await shop("one");
  const second = await shop("two");
  const email = `${run}.owner@codiq.test`;
  await registerOwner(base, email, PASSWORD);
  const member = { email: `${run}.ali@codiq.test`, displayName: "علي المحاسب" };
  await prisma.platformStaff.create({
    data: { ...member, roleCode: "accountant", passwordHash: await createPasswordHash(PASSWORD) },
  });
  let phone;
  ({ browser, phone } = await phoneBrowser());
  const asOwner = (viewport) =>
    signInPage(browser, base, {
      path: "/platform/login",
      ...{ email, password: PASSWORD, landing: `**${DESK}**`, viewport },
    });
  const page = await asOwner({ width: 390, height: 844 });
  const wide = await asOwner({ width: 1280, height: 900 });
  const errors = [];
  for (const one of [page, wide]) one.on("pageerror", (error) => errors.push(String(error)));
  const open = async (on, path) => {
    await on.goto(`${base}${DESK}${path}`);
    // Not «networkidle»: once an answer in the browser's cache is stale it is used at once and
    // renewed in the background, and the tool counts that renewal as a page still loading.
    await on.waitForFunction(
      () => document.querySelector("h1") && !document.querySelector(".animate-spin, .animate-pulse")
    );
  };
  const picture = async (on, name) => {
    const over = await on.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    assert.ok(over <= 0, `${name}: the page is ${over}px wider than the screen`);
    if (pictures) await on.screenshot({ path: `${pictures}/watch-${name}.png`, fullPage: true });
  };
  const light = (on) => on.getByTestId("platform-light");
  const seen = (locator) => locator.waitFor({ state: "visible", timeout: 15_000 });
  const accept = (on) => on.getByTestId("confirm-accept").click();

  // ── 1. green, then red ───────────────────────────────────────────────────
  await open(page, "");
  assert.equal(await light(page).getAttribute("data-colour"), "green");
  assert.equal((await buy(first)).status, 201);
  await prisma.$executeRawUnsafe(`
    CREATE FUNCTION codiq_test_break_orders() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.store_id IN ('${first.store.id}', '${second.store.id}') THEN
        RAISE EXCEPTION 'broken on purpose';
      END IF;
      RETURN NEW;
    END $$`);
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER codiq_test_break_orders BEFORE INSERT ON store_orders
    FOR EACH ROW EXECUTE FUNCTION codiq_test_break_orders()`);
  for (const one of [first, first, second])
    assert.deepEqual([(await buy(one)).status, (await buy(one)).stage], [500, "checkout"]);
  await assert.doesNotReject(async () => {
    for (let look = 0; look < 40; look += 1) {
      if ((await prisma.platformFaultStore.count()) === 2) return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error("the fault was not written down");
  });
  await open(page, "");
  assert.equal(await light(page).getAttribute("data-colour"), "red");
  await seen(light(page).getByText("الطلب لا يكتمل"));
  await seen(light(page).getByText("متجران"));
  await seen(page.getByRole("img", { name: "عطل يوقف البيع أو الدخول" }));
  await picture(page, "p-home");
  await open(wide, "");
  await picture(wide, "d-home");

  // ── 2. the fault, and its stores ─────────────────────────────────────────
  await page.getByTestId("light-open").click();
  const fault = page.getByTestId("open-fault");
  await seen(fault);
  assert.equal(await fault.count(), 1);
  await seen(page.getByTestId("part-shop-red"));
  await seen(page.getByTestId("part-market-green"));
  await fault.getByTestId("fault-stores").click();
  const row = fault.getByTestId(`hit-store-${second.store.slug}`);
  await seen(fault.getByTestId(`hit-store-${first.store.slug}`));
  await row.getByTestId("hit-store-stop").click();
  assert.ok(await row.getByTestId("hit-store-confirm").isDisabled(), "not without a reason");
  await row.getByRole("textbox").fill("طلبات لا تكتمل");
  await picture(page, "p-stop");
  await row.getByTestId("hit-store-confirm").click();
  await seen(row.getByTestId("hit-store-start"));
  const stopped = () => prisma.store.findUniqueOrThrow({ where: { id: second.store.id } });
  assert.deepEqual(
    [(await stopped()).status, (await stopped()).statusMessage],
    ["suspended", "طلبات لا تكتمل"]
  );
  await row.getByTestId("hit-store-start").click();
  await seen(row.getByTestId("hit-store-stop"));
  assert.equal((await stopped()).status, "active");
  await fault.getByText("للمبرمج").click();
  await seen(fault.getByText("POST /store/:storeSlug/checkout/guest"));

  // ── 3. told, and told that it is over ────────────────────────────────────
  await fault.getByTestId("announce").click();
  const words = `خلل في الطلب ${run}`;
  await fault.getByTestId("announce-words").fill(words);
  await fault.getByTestId("announce-now").click();
  await accept(page);
  await seen(fault.getByTestId("fault-told"));
  await picture(page, "p-status");
  await open(wide, "/status");
  await picture(wide, "d-status");
  const desk = await phone("merchant");
  await signInMerchantOnPage(desk, base, first.email, first.password);
  await seen(desk.getByText(words).first());
  await mend();
  await prisma.platformFault.updateMany({
    data: {
      openedAt: new Date(Date.now() - 50 * 60_000),
      lastAt: new Date(Date.now() - 31 * 60_000),
    },
  });
  await open(page, "/status");
  assert.equal(await light(page).getAttribute("data-colour"), "green");
  await seen(page.getByTestId("ended-faults").getByText("الطلب لا يكتمل"));
  await page.getByTestId("tell-over").click();
  await page.getByTestId("fault-told").waitFor({ state: "detached" });
  assert.equal(
    await prisma.incident.count({ where: { publicMessage: words, resolvedAt: null } }),
    0
  );
  assert.equal((await buy(first)).status, 201, "mended");

  // ── 4. wrong sign-ins ────────────────────────────────────────────────────
  const tryStaff = (password) =>
    fetch(`${base}/api/auth/platform/staff/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ email: member.email, password }),
    });
  for (let i = 0; i < 4; i += 1) assert.equal((await tryStaff("wrong password")).status, 401);
  assert.equal((await tryStaff(PASSWORD)).status, 200);
  await open(page, "/sign-ins");
  const tried = page.getByTestId("tried-account");
  await seen(tried.getByText("علي المحاسب، من طاقمك"));
  await seen(tried.getByText("٤ محاولات"));
  await picture(page, "p-signins");
  await open(wide, "/sign-ins");
  await picture(wide, "d-signins");
  await page.getByTestId("tries-shops").click();
  await seen(page.getByText("لا محاولات خطأ في آخر ٢٤ ساعة."));
  await page.getByTestId("tries-mine").click();
  const devices = page.getByTestId("open-device");
  assert.equal(await devices.count(), 3, "his two, and the member's");

  // ── 5. the open devices ──────────────────────────────────────────────────
  await tried.getByTestId("member-stop").click();
  await accept(page);
  await seen(tried.getByTestId("member-start"));
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="open-device"]').length === 2
  );
  assert.equal((await tryStaff(PASSWORD)).status, 401, "a stopped member does not enter");
  await tried.getByTestId("member-start").click();
  await seen(tried.getByTestId("member-stop"));
  assert.equal((await tryStaff(PASSWORD)).status, 200);
  await page.getByTestId("devices-end-all").click();
  await accept(page);
  await seen(page.getByText("خرجت كل الأجهزة، وبقي هذا الجهاز."));
  assert.equal(await devices.count(), 1);
  await open(wide, "/sign-ins");
  await wide.waitForURL("**/platform/login**");

  // ── 6. his alerts ────────────────────────────────────────────────────────
  await open(page, "/alerts");
  assert.ok(await page.getByTestId("alert-down").isDisabled());
  assert.ok(await page.getByTestId("alert-device").isDisabled());
  await seen(page.getByTestId("alert-log").getByText("دخول من جهاز جديد").first());
  await page.getByTestId("alert-copy").click();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="alert-copy"]').dataset.state === "unchecked"
  );
  await page.getByTestId("alert-test").click();
  await seen(page.getByText("بريد المنصة غير مضبوط بعد، فلن يصلك أي تنبيه."));
  await open(page, "/alerts");
  assert.equal(await page.getByTestId("alert-copy").getAttribute("data-state"), "unchecked");
  assert.equal(await page.getByTestId("alert-faults").getAttribute("data-state"), "checked");
  await picture(page, "p-alerts");
  await page.addInitScript(() => localStorage.setItem("codiq.theme", "dark"));
  await open(page, "/alerts");
  await picture(page, "n-alerts");
  await open(page, "/status");
  await picture(page, "n-status");

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ suite: "platform-monitoring.browser", status: "passed" }));
} finally {
  await clean();
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
