/**
 * ق-545, ق-564 (ق-393) — the market is hidden until its owner opens it, with nine verified stores.
 *
 *   1. With eight, a visitor finds no market: its pages answer 404 with the «not found» screen,
 *      and the sitemap does not name them. The rest of the site is as it was.
 *   2. The platform's owner sees it, and reads how many stores are missing, with nothing to press;
 *      a merchant listed in it reads that it is not open yet, and is given no link.
 *   3. The ninth opens nothing. The owner is mailed once and finds it among what waits for him.
 *   4. He presses, is asked, and it opens; nobody else may. A store that loses its mark does not
 *      close it again, and the press is in the platform's log, once.
 *   5. Open, it names only the categories that hold a product.
 *
 * Run: pnpm market:door:browser
 */
import assert from "node:assert/strict";
import { phoneBrowser, registerOwner, signInPage } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { seedListedStore } from "./helpers/market-store.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `door${Date.now().toString(36)}`;
const password = "MarketDoor!2026Strong";
const MOMENTS = { key: { in: ["market.opened_at", "market.ready_told_at"] } };
/** The owner's word on who a merchant is: its three columns are written together. */
const MARK = {
  identityVerifiedAt: true,
  identityVerifiedByOwnerId: true,
  identityDocumentKind: true,
};
const { dbUrl, prisma } = await testDatabase();
// Other suites' stores are set aside: this one counts to nine itself.
const others = await prisma.store.findMany({
  where: { identityVerifiedAt: { not: null } },
  select: { id: true, ...MARK },
});
const unmarked = Object.fromEntries(Object.keys(MARK).map((key) => [key, null]));
await prisma.store.updateMany({ where: { identityVerifiedAt: { not: null } }, data: unmarked });
await prisma.platformSetting.deleteMany({ where: MOMENTS });
const { web, base } = startWebServer({
  port: 3404,
  dbUrl,
  env: { CODIQ_MARKET_OPEN: "", CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const statusOf = async (path) => (await fetch(`${base}${path}`)).status;
const sitemap = async () => (await fetch(`${base}/sitemap-pages.xml`)).text();
const listed = [];
let browser;

try {
  await waitUntilUp(`${base}/api/health`);
  const merchantEmail = `${runId}@codiq.test`;
  const merchant = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone: `+9647${String(Date.now()).slice(-9)}`,
    email: merchantEmail,
    password,
  });
  const ownerEmail = `${runId}.owner@codiq.test`;
  await registerOwner(base, ownerEmail, password);
  const { id: identityVerifiedByOwnerId } = await prisma.platformOwner.findFirstOrThrow({
    where: { email: ownerEmail },
  });
  const verified = {
    identityVerifiedAt: new Date(),
    identityVerifiedByOwnerId,
    identityDocumentKind: "national_id",
  };
  const list = async (label, data) => {
    const seeded = await seedListedStore(prisma, {
      merchantId: merchant.payload.account.id,
      testId: runId,
      label,
    });
    listed.push(seeded.store.id);
    await prisma.store.update({ where: { id: seeded.store.id }, data });
    return seeded;
  };
  const { store, product } = await list("a", verified);
  for (const label of ["b", "c", "d", "e", "f", "g", "h"]) await list(label, verified);

  // ── 1. a visitor ─────────────────────────────────────────────────────────
  for (const path of ["/market", `/market/s/${store.slug}`, `/market/p/${product.id}`])
    assert.equal(await statusOf(path), 404, path);
  assert.equal((await fetch(`${base}/market`)).headers.get("x-robots-tag"), "noindex");
  assert.ok(!(await sitemap()).includes("/market"), "no search engine is sent there");
  assert.deepEqual([await statusOf("/"), await statusOf(`/store/${store.slug}`)], [200, 200]);
  const opened = await phoneBrowser();
  browser = opened.browser;
  const visitor = await opened.phone("visitor");
  await visitor.goto(`${base}/market/stores`);
  await visitor.getByTestId("not-found").waitFor();
  assert.equal(await visitor.getByTestId("market-shell").count(), 0);

  // ── 2. the owner, and a merchant ─────────────────────────────────────────
  const owner = await signInPage(browser, base, {
    path: "/platform/login",
    email: ownerEmail,
    password,
    landing: /\/platform\/dashboard/,
  });
  await owner.goto(`${base}/platform/dashboard/market`);
  const line = owner.getByTestId("platform-market-hidden");
  assert.match(await line.innerText(), /٨ من ٩/);
  assert.equal(await owner.getByTestId("platform-market-open").count(), 0, "nothing to press");
  const press = (page) =>
    page.request.post(`${base}/api/platform/market/door/open`, { headers: { origin: base } });
  const early = await press(owner);
  assert.deepEqual([early.status(), (await early.json()).error.code], [409, "MARKET_NOT_READY"]);
  if (process.env.SHOTS) await owner.screenshot({ path: `${process.env.SHOTS}/door-owner.png` });
  await owner.goto(`${base}/market`);
  await owner.getByTestId("market-shell").waitFor();
  const desk = await signInPage(browser, base, {
    path: "/merchant/login",
    email: merchantEmail,
    password,
    landing: /\/merchant\/stores/,
  });
  await desk.goto(`${base}/merchant/stores/${store.slug}/dashboard/settings/market`);
  await desk.getByTestId("market-not-open").waitFor();
  assert.equal(await desk.getByRole("link", { name: "صفحتك في السوق" }).count(), 0);
  if (process.env.SHOTS) await desk.screenshot({ path: `${process.env.SHOTS}/door-merchant.png` });
  assert.equal((await desk.goto(`${base}/market`)).status(), 404, "a merchant is a visitor there");

  // ── 3. the ninth ─────────────────────────────────────────────────────────
  const { store: ninth } = await list("i", { identityDueAt: new Date(Date.now() + 864e5) });
  const told = () =>
    prisma.notificationOutbox.findMany({
      where: { eventType: "platform.market_ready", recipient: ownerEmail },
    });
  assert.equal((await told()).length, 0, "listed, and not verified yet");
  const verify = `${base}/api/platform/identity/stores/${ninth.id}/verify`;
  const done = await owner.request.post(verify, { headers: { origin: base } });
  assert.equal(done.status(), 200, await done.text());
  const [mail, ...more] = await told();
  assert.deepEqual([mail?.storeId, mail?.recipientKind, more.length], [null, "account", 0]);
  const { tellMarketReady } = await import("../src/services/market-door.ts");
  await Promise.all([tellMarketReady(), tellMarketReady()]);
  assert.equal((await told()).length, 1, "told once, whoever looks again");
  const { renderMessage } = await import("../src/notifications/outbox/render.ts");
  assert.match(renderMessage(mail).body, /إلا بضغطة منك/);
  await new Promise((resolve) => setTimeout(resolve, 11_000)); // longer than the server's memory
  for (const path of ["/market", `/market/s/${store.slug}`])
    assert.equal(await statusOf(path), 404, `${path}: nine stores, and still hidden`);
  assert.ok(!(await sitemap()).includes("/market"));

  // ── 4. the owner's press ─────────────────────────────────────────────────
  assert.equal((await press(desk)).status(), 403, "not a merchant's to open");
  await owner.goto(`${base}/platform/dashboard`);
  await owner.getByTestId("owner-home-awaiting-market_ready").click();
  await owner.waitForURL(/\/platform\/dashboard\/market$/);
  await owner.getByTestId("platform-market-open").click();
  await owner.getByTestId("confirm-dialog").waitFor();
  if (process.env.SHOTS) await owner.screenshot({ path: `${process.env.SHOTS}/door-ask.png` });
  await owner.getByTestId("confirm-cancel").click();
  assert.equal(await statusOf("/market"), 404, "asked, and he said no");
  if (process.env.SHOTS) await owner.screenshot({ path: `${process.env.SHOTS}/door-ready.png` });
  await owner.getByTestId("platform-market-open").click();
  await owner.getByTestId("confirm-accept").click();
  await owner.getByTestId("platform-market-opened").waitFor();
  assert.equal(await statusOf("/market"), 200);
  await visitor.goto(`${base}/market`);
  await visitor.getByTestId("market-shell").waitFor();
  assert.ok((await sitemap()).includes(`<loc>${base}/market</loc>`));
  await prisma.store.update({ where: { id: ninth.id }, data: unmarked });
  const again = await press(owner);
  assert.deepEqual(await again.json(), {
    ...{ open: true, ready: false },
    ...{ verifiedStores: 8, storesToOpen: 9 },
  });
  const log = await prisma.platformAuditEvent.findMany({
    where: { action: "setting_changed", metadata: { path: ["setting"], equals: "market_open" } },
  });
  assert.equal(log.length, 1, "pressed twice, opened once");
  await owner.goto(`${base}/platform/dashboard`);
  await owner.getByTestId("owner-home").waitFor();
  assert.equal(await owner.getByTestId("owner-home-awaiting-market_ready").count(), 0);

  // ── 5. only what holds a product ─────────────────────────────────────────
  const make = (label, data = {}) =>
    prisma.marketCategory.create({
      data: { slug: `${runId}-${label}`, nameAr: `قسم ${label}`, sortOrder: 0, ...data },
    });
  const [full, empty] = [await make("full"), await make("empty")];
  const child = await make("child", { parentId: full.id });
  await make("bare-child", { parentId: full.id });
  await prisma.product.update({ where: { id: product.id }, data: { marketCategoryId: child.id } });
  const mine = async () => {
    const { categories } = await (await fetch(`${base}/api/market/categories`)).json();
    return categories
      .filter((node) => node.slug.startsWith(runId))
      .map((node) => [node.slug, node.children.map((under) => under.slug)]);
  };
  // The tree is held for a minute, and the owner's own edit forgets it.
  await owner.request.put(`${base}/api/platform/market/categories/${empty.id}`, {
    data: { name: "قسم فارغ", parentId: null, sortOrder: 0, isActive: true },
    headers: { origin: base },
  });
  assert.deepEqual(await mine(), [[full.slug, [child.slug]]]);
  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "market-door", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  // Out of the market, so the next suite counts none of them.
  await prisma.store.updateMany({
    where: { id: { in: listed } },
    data: { isActive: false, ...unmarked },
  });
  await prisma.product.updateMany({
    where: { storeId: { in: listed } },
    data: { marketCategoryId: null },
  });
  await prisma.marketCategory.deleteMany({
    where: { slug: { startsWith: runId }, parentId: { not: null } },
  });
  await prisma.marketCategory.deleteMany({ where: { slug: { startsWith: runId } } });
  await prisma.platformSetting.deleteMany({ where: MOMENTS });
  for (const { id, ...mark } of others)
    await prisma.store.updateMany({ where: { id }, data: mark });
  await prisma.$disconnect();
}
