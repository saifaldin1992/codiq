/**
 * ق-545 (ق-393) — the market is hidden until nine verified stores are in it.
 *
 *   1. With eight, a visitor finds no market: its pages answer 404 with the «not found» screen,
 *      and the sitemap does not name them. The rest of the site is as it was.
 *   2. The platform's owner sees it, and reads how many stores are missing; a merchant listed in
 *      it reads that it is not open yet, and is given no link.
 *   3. The ninth opens it by itself, and a store that loses its mark does not close it again.
 *   4. Open, it names only the categories that hold a product.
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
const OPENED = { key: "market.opened_at" };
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
await prisma.platformSetting.deleteMany({ where: OPENED });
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
  const { store: ninth } = await list("i", verified);
  const until = Date.now() + 20_000;
  while ((await statusOf("/market")) !== 200) {
    assert.ok(Date.now() < until, "nine stores open it");
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  await visitor.goto(`${base}/market`);
  await visitor.getByTestId("market-shell").waitFor();
  assert.ok((await sitemap()).includes(`<loc>${base}/market</loc>`));
  await prisma.store.update({ where: { id: ninth.id }, data: unmarked });
  const door = await owner.request.get(`${base}/api/platform/market/door`);
  assert.deepEqual(await door.json(), { open: true, verifiedStores: 8, storesToOpen: 9 });

  // ── 4. only what holds a product ─────────────────────────────────────────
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
  await prisma.platformSetting.deleteMany({ where: OPENED });
  for (const { id, ...mark } of others)
    await prisma.store.updateMany({ where: { id }, data: mark });
  await prisma.$disconnect();
}
