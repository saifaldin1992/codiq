/**
 * ق-566 in a real browser — «إشعار الطلب الجديد على هذا الجهاز».
 *
 *   home      the reminder: one press asks the browser, registers /push-sw.js on a path with no
 *             page (never "/", the till's), saves this browser as the merchant's, and is gone.
 *   settings  the same switch, and the mail that has no switch; the dashboard is an app a phone
 *             can install.
 *   the link  a notification of his OTHER store opens that very order; signed out, he lands on it
 *             after he signs in.
 *   kept      a browser the server forgot is saved again when the dashboard opens; signing out
 *             forgets it. With his session over already the browser itself lets go (ق-568).
 *   iPhone    in the browser it cannot say yes: the steps to the home screen stand in its place.
 *
 * The browser's push service is stood in (helpers/phone-push.mjs); the rest is real.
 */
import assert from "node:assert/strict";
import { generateVAPIDKeys } from "web-push";
import { killTree } from "./helpers/child-process.mjs";
import {
  merchantWithStore,
  phoneBrowser,
  signInMerchantOnPage,
} from "./helpers/browser-session.mjs";
import { guestPurchase } from "./helpers/guest-purchase.mjs";
import { browserKeys, deliverAndRead, fakePushManager, workersOf } from "./helpers/phone-push.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { twoStores } from "./helpers/two-stores.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `mpush${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const vapid = generateVAPIDKeys();
const { web, base } = startWebServer({
  port: 3412,
  dbUrl,
  env: { CODIQ_VAPID_PUBLIC_KEY: vapid.publicKey, CODIQ_VAPID_PRIVATE_KEY: vapid.privateKey },
});
const prefix = `https://fcm.googleapis.com/fcm/send/${runId}-`;
const rows = () =>
  prisma.pushSubscription.findMany({ where: { endpoint: { startsWith: prefix } } });
const shot = (page, name) =>
  process.env.SHOTS
    ? page.screenshot({ path: `${process.env.SHOTS}/merchant-push-${name}.png`, fullPage: true })
    : null;

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await phoneBrowser({ fullBrowser: true });
  browser = opened.browser;
  const { email, password, store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const second = (await twoStores(prisma, store)).newer;
  const page = await opened.phone("merchant");
  await page.context().grantPermissions(["notifications"], { origin: base });
  await page.addInitScript(fakePushManager, { keys: browserKeys(), prefix });

  // ── home ───────────────────────────────────────────────────────────────────
  await signInMerchantOnPage(page, base, email, password);
  const card = page.getByTestId("merchant-push");
  await card.waitFor();
  await shot(page, "home");
  await card.getByTestId("merchant-push-switch").click();
  await card.getByText("الإشعارات مفعّلة على هذا الهاتف.").waitFor();
  const [saved] = await rows();
  assert.equal(saved?.merchantId, store.merchantId, "saved as the merchant's own");
  assert.deepEqual(await workersOf(page), [["/merchant/push/", `${base}/push-sw.js`]]);
  await page.reload();
  await page.getByTestId("merchant-home").waitFor();
  await page.waitForLoadState("networkidle");
  assert.equal(await card.count(), 0, "said yes: the reminder is gone");

  // ── settings ───────────────────────────────────────────────────────────────
  const settings = `${base}/merchant/stores/${store.slug}/dashboard/settings/notifications`;
  await page.goto(settings);
  await card.getByText("أوقف الإشعارات").waitFor();
  await page.getByTestId("notif-order-mail").getByText("يصلك دائماً", { exact: false }).waitFor();
  assert.equal(await page.getByTestId("notif-pref-orderCreated").count(), 0, "no switch for it");
  await page.getByTestId("notif-pref-lowStock").waitFor();
  await shot(page, "settings");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await page.request.get(`${base}${href}`)).json();
  assert.deepEqual([manifest.start_url, manifest.display], ["/merchant/dashboard", "standalone"]);
  for (const { src } of manifest.icons)
    assert.equal((await page.request.get(`${base}${src}`)).status(), 200, src);

  // ── the link of a new order, in the store he is not in ─────────────────────
  const product = await prisma.product.findFirstOrThrow({ where: { storeId: second.id } });
  const bought = await guestPurchase({
    ...{ base, prefix: "/api", ip: "10.0.0.9", slug: second.slug, productId: product.id },
    ...{ n: 7, key: `${runId}-guest-order-0001` },
  });
  assert.equal(bought.status, 201, JSON.stringify(bought.payload));
  const { id, orderNumber } = bought.payload.order;
  const message = {
    title: second.name,
    body: `طلب جديد رقم ${orderNumber}`,
    url: `/merchant/stores/${second.slug}/dashboard/orders/${id}`,
    tag: `new-order-${id}`,
  };
  assert.deepEqual(await deliverAndRead(page, base, "/merchant/push/", message), message);
  await page.goto(`${base}${message.url}`);
  await page.getByRole("heading", { name: orderNumber, exact: false }).first().waitFor();
  await shot(page, "order");

  // ── kept, and forgotten ────────────────────────────────────────────────────
  await prisma.pushSubscription.deleteMany({ where: { endpoint: { startsWith: prefix } } });
  await Promise.all([
    page.waitForResponse(
      (answer) =>
        answer.url().endsWith("/api/merchant/push/subscription") &&
        answer.request().method() === "PUT"
    ),
    page.reload(),
  ]);
  assert.equal((await rows()).length, 1, "saved again by itself");
  await page.getByRole("button", { name: "فتح القائمة" }).click();
  await page.getByRole("button", { name: "تسجيل الخروج" }).first().click();
  await page.waitForURL("**/merchant/login");
  assert.equal((await rows()).length, 0, "signed out: this phone hears no more");
  await page.goto(`${base}${message.url}`);
  await page.waitForURL("**/merchant/login?to=*");
  await page.getByLabel("البريد الإلكتروني أو رقم الهاتف").fill(email);
  await page.getByLabel("كلمة المرور", { exact: true }).fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(`**${message.url}`);
  await page.getByRole("heading", { name: orderNumber, exact: false }).first().waitFor();
  const held = () => page.evaluate(() => localStorage.getItem("fake-push:/merchant/push/"));
  await page.goto(settings);
  await page.waitForLoadState("networkidle");
  await card.getByTestId("merchant-push-switch").click();
  await card.getByText("أوقف الإشعارات").waitFor();
  assert.ok(await held(), "yes again on this phone");
  await page.getByRole("button", { name: "فتح القائمة" }).click();
  await prisma.merchantSession.updateMany({
    where: { merchantId: store.merchantId },
    data: { revokedAt: new Date() },
  });
  await page.getByRole("button", { name: "تسجيل الخروج" }).first().click();
  await page.waitForURL("**/merchant/login*");
  assert.equal(await held(), null, "a session over already: the browser lets go by itself");
  const cookies = (await page.context().cookies(base)).map(({ name }) => name);
  assert.ok(!cookies.some((name) => name.endsWith("codiq_session")), "…and holds no session");

  // ── an iPhone, still in its browser ────────────────────────────────────────
  const iphone = await opened.phone("iphone");
  await iphone.addInitScript(() => {
    delete window.PushManager;
    delete window.Notification;
  });
  await signInMerchantOnPage(iphone, base, email, password);
  const steps = iphone.getByTestId("merchant-push-iphone");
  await steps.getByText("إضافة إلى الشاشة الرئيسية", { exact: false }).waitFor();
  assert.equal(await steps.getByRole("listitem").count(), 3);
  assert.equal(await iphone.getByTestId("merchant-push-switch").count(), 0);
  await shot(iphone, "iphone");
  await iphone.getByRole("button", { name: "لاحقاً" }).click();
  await steps.waitFor({ state: "detached" });
  await iphone.reload();
  await iphone.getByTestId("merchant-home").waitFor();
  await iphone.waitForLoadState("networkidle");
  assert.equal(await steps.count(), 0, "«لاحقاً» is remembered on this phone");

  assert.deepEqual(opened.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "merchant-push-browser", ok: true }));
} finally {
  await browser?.close();
  await prisma.pushSubscription
    .deleteMany({ where: { endpoint: { startsWith: prefix } } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
