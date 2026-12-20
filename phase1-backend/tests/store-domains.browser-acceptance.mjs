/**
 * ق-334 in a real browser — «نطاقك الخاصّ».
 *
 *   The owner finds it under «الإعدادات», types his domain (with https:// and capitals — it is
 *   cleaned), and is shown the two records to copy. «تحقّق الآن» says which record is missing
 *   (the name is on .invalid, so no record is ever found and Cloudflare is never asked). A live
 *   domain reads «يعمل» and the store's address; «احذف النطاق» asks first and frees the store.
 */
import assert from "node:assert/strict";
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

  await page.getByRole("button", { name: "احذف النطاق" }).click();
  await page.getByTestId("confirm-accept").click();
  await page.getByRole("button", { name: "اربط النطاق" }).waitFor();
  assert.equal(await prisma.storeDomain.count({ where: { storeId: store.id } }), 0);
  const after = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  assert.equal(after.customDomain, null, "the store stops answering on the name");
  summary.removed = true;

  assert.deepEqual(desk.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "domains-browser", ok: true, summary }, null, 2));
} finally {
  await prisma.storeDomain.deleteMany({ where: { hostname } }).catch(() => undefined);
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
