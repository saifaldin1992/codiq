/**
 * ق-509 (الشغلة 109) in a real browser — «تاجر يغير شعاره ولونه مرة وحدة، ويطلع بالمتجر والوصل
 * والإيميل وصورة المشاركة»:
 *   · the preview takes what is chosen; the store keeps its look until the save, and «تراجع»
 *     brings the saved one back;
 *   · one save, and the logo and the colour are in the store, the printed invoice, a customer's
 *     mail, the picture of a shared link and the phone's icon;
 *   · an icon of the merchant's own replaces the made one; the cover stands above the front page;
 *   · a file that is no picture is refused and nothing of that save is kept.
 *
 * Needs `pnpm build` first and a migrated test database.
 */
import assert from "node:assert/strict";
import sharp from "sharp";
import { merchantDesk } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `mylook${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const moto = await startMotoBucket(5231, `codiq-${runId}`);
const { web, base } = startWebServer({ port: 3411, dbUrl });
process.env.CODIQ_PUBLIC_BASE_URL = base;
const ROSE = "#c2417a";

const picture = async (name, background, width = 300, height = 300) => ({
  name: `${name}.png`,
  mimeType: "image/png",
  buffer: await sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer(),
});

/** The colour of one point of a picture, as «red», «green», «blue» or its own numbers. */
async function pointOf(address, at) {
  const answer = await fetch(new URL(address, base));
  assert.equal(answer.status, 200, address);
  const image = sharp(Buffer.from(await answer.arrayBuffer()));
  const { width, height } = await image.metadata();
  const place = { left: Math.floor(width * at), top: Math.floor(height * at) };
  const raw = await image
    .extract({ ...place, width: 1, height: 1 })
    .raw()
    .toBuffer();
  return { type: answer.headers.get("content-type"), width, height, rgb: [...raw.subarray(0, 3)] };
}
const near = (rgb, hex, what) => {
  const want = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  assert.ok(
    rgb.every((value, i) => Math.abs(value - want[i]) < 14),
    `${what}: ${rgb} for ${want}`
  );
};

async function customerMail(store) {
  const { processOutboxBatch } = await import("../src/notifications/outbox-worker.ts");
  const { FakeNotificationProvider } = await import("./helpers/fake-notification-provider.ts");
  const recipient = `${runId}.${Math.random().toString(36).slice(2)}@example.com`;
  await prisma.notificationOutbox.create({
    data: {
      ...{ storeId: store.id, eventType: "order.courier_dispatched", recipientKind: "customer" },
      ...{ channel: "email", recipient, dedupeKey: recipient },
      payload: {
        ...{ storeName: store.name, orderNumber: "1024", itemCount: 1, totalIqd: 25000 },
        trackingUrl: `/store/${store.slug}/track`,
      },
    },
  });
  const provider = new FakeNotificationProvider();
  await processOutboxBatch(provider, { now: new Date(Date.now() + 1000), batchSize: 50 });
  const mail = provider.sent.find((message) => message.to === recipient);
  assert.ok(mail, "the mail went out");
  return mail;
}

const orderIn = (store) =>
  prisma.storeOrder.create({
    data: {
      ...{ storeId: store.id, orderNumber: "1024", status: "new", source: "storefront" },
      ...{ customerName: "زينب كاظم", recipientPhone: "+9647711234567" },
      ...{ shippingGovernorate: "Baghdad", shippingAddressLine1: "الكرادة" },
      ...{ subtotalIqd: 25000, totalIqd: 25000 },
      items: {
        create: [{ productName: "كوب", quantity: 1, unitPriceIqd: 25000, lineTotalIqd: 25000 }],
      },
    },
  });

let desk;
try {
  await waitUntilUp(`${base}/api/health`);
  desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  const { page, store } = desk;
  const id = (name) => page.getByTestId(name);
  const saved = () => prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  const publicLook = async () =>
    (await fetch(`${base}/api/store/${store.slug}/public-config`)).json();
  const shots = process.env.CODIQ_TEST_ARTIFACTS_DIR;
  const shot = (name, what = page) =>
    shots && what.screenshot({ path: `${shots}/look-${name}.png` });
  const save = async (status = 200) => {
    const [answer] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/look")),
      id("look-save").click(),
    ]);
    assert.equal(answer.status(), status, await answer.text());
  };

  // ── tried, not saved ───────────────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard/settings/look`);
  await id("store-look").waitFor();
  assert.ok(await id("look-save").isDisabled(), "nothing to save yet");
  await id("look-logo-file").setInputFiles(await picture("logo", "#00aa00"));
  await id("look-colour-rose").click();
  await id("look-font-tajawal").click();
  const accentHere = () =>
    id("look-preview").evaluate((el) => el.style.getPropertyValue("--codiq-accent"));
  assert.equal(await accentHere(), ROSE, "the preview wears the colour at once");
  assert.ok(!("theme" in (await publicLook())), "the store does not, before the save");
  await shot("editor");
  for (const view of ["invoice", "mail", "link", "phone"]) {
    await id(`look-view-${view}`).click();
    await shot(view, id("look-preview"));
  }
  await id("look-undo").click();
  assert.equal(await accentHere(), "", "«تراجع» brings the saved look back");
  assert.ok(await id("look-save").isDisabled());

  // ── one save ───────────────────────────────────────────────────────────────
  await id("look-logo-file").setInputFiles(await picture("logo", "#00aa00"));
  await id("look-colour-rose").click();
  await id("look-font-tajawal").click();
  await save();
  await id("look-state").getByText("كل شيء محفوظ").waitFor();
  const look = await publicLook();
  assert.deepEqual(look.theme, { accent: ROSE, font: "tajawal" });
  near((await pointOf(look.logoUrl, 0.5)).rgb, "#00aa00", "the logo in the store");

  // The store.
  const shopper = await page.context().newPage();
  await shopper.goto(`${base}/store/${store.slug}`);
  await shopper.getByTestId("storefront-shell").waitFor();
  await shopper.locator(`img[src="${look.logoUrl}"]`).first().waitFor();
  await shopper.waitForFunction(
    (want) =>
      getComputedStyle(document.documentElement).getPropertyValue("--codiq-accent").trim() === want,
    ROSE
  );

  // The invoice.
  const order = await orderIn(store);
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard/orders/${order.id}`);
  await id("order-print-invoice").click();
  await id("invoice").waitFor();
  const paper = await id("invoice").evaluate((sheet) => {
    const style = getComputedStyle(sheet);
    const logo = sheet.querySelector('[data-testid="paper-logo"]');
    return {
      accent: style.getPropertyValue("--codiq-accent").trim(),
      font: style.fontFamily,
      logo: logo?.getAttribute("src"),
    };
  });
  assert.equal(paper.accent, ROSE, "the invoice is in the store's colour");
  assert.match(paper.font, /Tajawal/, "and its font");
  assert.equal(paper.logo, look.logoUrl, "with its logo");

  // A customer's mail.
  const mail = await customerMail(store);
  assert.ok(mail.html?.includes(`background:${ROSE}`), "the mail is in the store's colour");
  assert.ok(mail.html.includes(store.name) && mail.html.includes("1024"), "with its words");
  assert.ok(mail.html.includes(`href="${base}/store/${store.slug}/track"`), "and its button");
  assert.ok(!mail.html.includes("كودك"), "nothing of the platform's");
  const inMail = /<img src="([^"]+)"/.exec(mail.html)?.[1].replaceAll("&amp;", "&");
  near((await pointOf(inMail, 0.5)).rgb, "#00aa00", "the logo in the mail");

  // The picture of a shared link.
  const head = await (await fetch(`${base}/store/${store.slug}`)).text();
  const shared = /property="og:image"\s+content="([^"]+)"/.exec(head)?.[1].replaceAll("&amp;", "&");
  const middle = await pointOf(shared, 0.5);
  assert.equal(middle.type, "image/jpeg");
  near(middle.rgb, "#00aa00", "the logo in the shared picture");
  near((await pointOf(shared, 0.03)).rgb, ROSE, "on the store's colour");

  // The phone's icon, made from the two.
  const iconOf = async () => {
    const link = `${base}/api/store/${store.slug}/manifest.webmanifest`;
    return (await (await fetch(link)).json()).icons[0];
  };
  const made = await iconOf();
  assert.deepEqual([made.type, made.sizes], ["image/png", "512x512"], "an iPhone can draw it");
  const corner = await pointOf(made.src, 0.03);
  assert.deepEqual([corner.width, corner.height], [512, 512]);
  near(corner.rgb, ROSE, "the icon stands on the store's colour");

  // ── the merchant's own icon, and the cover ─────────────────────────────────
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard/settings/look`);
  await id("look-icon-file").setInputFiles(await picture("icon", "#0000ff"));
  await id("look-cover-file").setInputFiles(await picture("cover", "#aa0000", 1200, 400));
  await save();
  const own = await iconOf();
  assert.notEqual(own.src, made.src, "a new address for a new icon");
  near((await pointOf(own.src, 0.03)).rgb, "#0000ff", "the merchant's own icon");
  // A new visitor: a page already open keeps the store's face for a minute (cachePublicStorefront).
  const visitor = await (await desk.browser.newContext()).newPage();
  await visitor.goto(`${base}/store/${store.slug}`);
  const cover = await visitor.getByTestId("home-cover").getAttribute("src");
  near((await pointOf(cover, 0.5)).rgb, "#aa0000", "the cover above the front page");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await id("look-preview").waitFor();
  await shot("phone-screen");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(wide <= 390, `nothing runs off a phone's edge: ${wide}`);
  const [saves, pages] = [await id("look-save").boundingBox(), await id("phone-bar").boundingBox()];
  assert.ok(saves.y + saves.height <= pages.y, "«حفظ» stands above the phone's bar of pages");
  await page.setViewportSize({ width: 1280, height: 900 });

  // ── refused whole ──────────────────────────────────────────────────────────
  const before = await saved();
  await id("look-colour-garden").click();
  await id("look-logo-file").setInputFiles({
    ...{ name: "logo.png", mimeType: "image/png" },
    buffer: Buffer.from("this is no picture"),
  });
  await save(422);
  await id("look-failure").waitFor();
  assert.deepEqual(await saved(), before, "neither the picture nor the colour");
  assert.ok(await id("look-save").isEnabled(), "what was chosen is still there to mend");
  await id("look-undo").click();

  // ── taken away ─────────────────────────────────────────────────────────────
  await id("look-logo-none").click();
  await id("look-icon-made").click();
  await id("look-cover-none").click();
  await id("look-colour-default").click();
  await save();
  const bare = await saved();
  assert.deepEqual(
    [bare.logoObjectKey, bare.appIconObjectKey, bare.coverObjectKey, bare.themeAccent],
    [null, null, null, null]
  );
  const { ListObjectsV2Command } = await import("@aws-sdk/client-s3");
  const left = await moto.s3.send(new ListObjectsV2Command({ Bucket: moto.bucket }));
  assert.equal(left.KeyCount ?? 0, 0, "no picture is left that nothing points at");
  assert.equal((await iconOf()).type, "image/svg+xml", "the first letter again");
  assert.ok(!(await customerMail(store)).html.includes("<img"), "a mail with no logo has no gap");

  assert.deepEqual(desk.errors, []);
  console.log(JSON.stringify({ suite: "store-look", status: "passed" }));
} finally {
  await desk?.browser.close();
  await killTree(web);
  await moto.stop();
  await prisma.$disconnect();
}
