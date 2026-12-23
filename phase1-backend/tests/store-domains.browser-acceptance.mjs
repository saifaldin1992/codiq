/**
 * ق-334 in a real browser — «نطاقك الخاصّ».
 *
 *   The owner finds it under «الإعدادات», types his domain (with https:// and capitals — it is
 *   cleaned), and is shown the two records to copy. «تحقّق الآن» says which record is missing
 *   (the name is on .invalid, so no record is ever found and Cloudflare is never asked). A live
 *   domain reads «يعمل» and the store's address; «احذف النطاق» asks first and frees the store.
 *
 *   ق-419: his domain opens his store — from its root, and from a dashboard's address typed on it.
 *   One missing record shows the table again with what is missing. A plan without the feature shows
 *   the lock over the form, which cannot be pressed.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { merchantDesk, openSettingsScreen } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `domui${Date.now().toString(36)}`;
const hostname = `shop.${runId}.invalid`;
const target = "stores.codiq-test.invalid";
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({
  port: 3316,
  dbUrl,
  env: {
    CODIQ_CUSTOM_DOMAIN_TARGET: target,
    CODIQ_CF_SAAS_ZONE_ID: "zone-browser-test",
    CODIQ_CF_SAAS_API_TOKEN: "token-browser-test",
  },
});

let browser;
let visitor;
const summary = {};
try {
  await waitUntilUp(`${base}/api/health`);
  const desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  ({ browser } = desk);
  const { page, store } = desk;

  await openSettingsScreen(page, "نطاقك الخاصّ", "/settings/domain", "domain");
  await page.getByLabel("النطاق").fill(`HTTPS://${hostname.toUpperCase()}/`);
  await page.getByRole("button", { name: "اربط النطاق" }).click();
  const records = page.getByTestId("domain-records");
  await records.waitFor();
  const saved = await prisma.storeDomain.findUniqueOrThrow({ where: { storeId: store.id } });
  assert.equal(saved.hostname, hostname);
  await records.getByText(saved.token).waitFor();
  await records.getByText(target).waitFor();
  assert.equal(await page.getByTestId("domain-status").textContent(), "ننتظر السجلّات");
  summary.records = true;

  await page.getByTestId("domain-check").click();
  await page.getByTestId("domain-problem").getByText(/TXT/).waitFor();
  assert.equal(
    (await prisma.storeDomain.findUniqueOrThrow({ where: { id: saved.id } })).status,
    "pending_dns"
  );
  summary.checked = true;

  await prisma.$transaction([
    prisma.storeDomain.update({
      where: { id: saved.id },
      data: { status: "active", activatedAt: new Date(), lastProblem: null },
    }),
    prisma.store.update({ where: { id: store.id }, data: { customDomain: hostname } }),
  ]);
  await page.reload();
  await page.getByText(`متجرك يفتح الآن على ${hostname}.`).waitFor();
  assert.equal(await page.getByTestId("domain-status").textContent(), "يعمل");
  assert.equal(await page.getByTestId("domain-records").count(), 0, "no records once live");
  summary.live = true;

  await prisma.storeDomain.update({
    where: { id: saved.id },
    data: { failingSince: new Date(), lastProblem: "لم نجد سجلّ TXT" },
  });
  await page.reload();
  await page.getByTestId("domain-problem").getByText(/TXT/).waitFor();
  await page.getByTestId("domain-records").getByText(saved.token).waitFor();
  summary.failing = true;

  // The visitor's side: a browser for whom his domain leads to this server.
  visitor = await chromium.launch({
    executablePath: process.env.CODIQ_CHROMIUM_PATH || undefined,
    args: [`--host-resolver-rules=MAP ${hostname} 127.0.0.1`],
  });
  const shop = await visitor.newPage();
  const refused = [];
  shop.on("response", (response) => {
    if (response.status() === 404) refused.push(new URL(response.url()).pathname);
  });
  const own = `http://${hostname}:3316`;
  for (const path of ["/", "/platform/login", "/merchant/login", "/market"]) {
    await shop.goto(`${own}${path}`);
    await shop.getByText(store.name).first().waitFor();
    assert.equal(new URL(shop.url()).pathname, `/store/${store.slug}`, path);
  }
  assert.equal(await shop.locator('input[type="password"]').count(), 0, "no sign-in form");
  assert.deepEqual(refused, [], "the storefront asks its own domain for nothing it is refused");
  summary.visitor = true;

  await page.getByRole("button", { name: "احذف النطاق" }).click();
  await page.getByTestId("confirm-accept").click();
  await page.getByRole("button", { name: "اربط النطاق" }).waitFor();
  assert.equal(await prisma.storeDomain.count({ where: { storeId: store.id } }), 0);
  const after = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  assert.equal(after.customDomain, null, "the store stops answering on the name");
  summary.removed = true;

  const free = await prisma.plan.findUniqueOrThrow({ where: { code: "free" } });
  const terms = await prisma.planVersion.findFirstOrThrow({
    where: { planId: free.id },
    orderBy: { version: "desc" },
  });
  await prisma.merchantSubscription.updateMany({
    where: { merchantId: store.merchantId, status: "active" },
    data: { planId: free.id, planVersionId: terms.id },
  });
  await page.reload();
  const gate = page.getByTestId("plan-gate-custom_domain");
  await gate.waitFor();
  assert.ok(await gate.getByRole("button", { name: "اربط النطاق" }).isDisabled());
  assert.ok(await gate.getByTestId("plan-gate-upgrade").isVisible());
  summary.locked = true;

  assert.deepEqual(desk.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "domains-browser", ok: true, summary }, null, 2));
} finally {
  await prisma.storeDomain.deleteMany({ where: { hostname } }).catch(() => undefined);
  await browser?.close();
  await visitor?.close();
  await prisma.$disconnect();
  await killTree(web);
}
