/**
 * ق-323 in a real browser — «مفاتيح الربط».
 *
 *   The merchant finds «الربط والتكامل» under «الإعدادات», names a key and makes it; the secret is
 *   shown once and works from outside the browser; a reload no longer shows it; «ألغِ» asks,
 *   then the key stops working.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { merchantDesk, openFromMenu } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `apikui${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3293, dbUrl });

let browser;
const summary = {};
try {
  await waitUntilUp(`${base}/api/health`);
  const desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  ({ browser } = desk);
  const { page, store } = desk;

  await openFromMenu(page, "الإعدادات", "الربط والتكامل", "/settings/api-keys", "api-keys");
  await page.getByText("لا مفاتيح بعد.").waitFor();
  await page.getByTestId("api-key-name").fill("برنامج المخزن");
  await page.getByTestId("api-key-create").click();
  const shown = page.getByTestId("api-key-secret");
  await shown.waitFor();
  const secret = (await shown.locator("code").textContent())?.trim() ?? "";
  assert.match(secret, /^cdq_[A-Za-z0-9_-]{43}$/);
  await page.getByText("برنامج المخزن").waitFor();
  summary.made = true;

  const products = `${base}/api/merchant/stores/${store.slug}/products`;
  const outside = await fetch(products, { headers: { authorization: `Bearer ${secret}` } });
  assert.equal(outside.status, 200, "the key works from outside the browser");
  summary.works = true;

  await page.reload();
  await page.getByTestId("api-keys").waitFor();
  await page.getByText("برنامج المخزن").waitFor();
  assert.equal(await page.getByTestId("api-key-secret").count(), 0, "shown once only");
  assert.equal(await page.getByText(secret).count(), 0);

  // ق-342: on a plan that does not open keys the screen says so — and a key the merchant has
  // keeps working and stays revocable under the line.
  const free = await prisma.plan.findUniqueOrThrow({ where: { code: "free" } });
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  await prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { planId: free.id },
  });
  await page.reload();
  await page.getByTestId("plan-gate-api_keys").waitFor();
  const stillWorks = await fetch(products, { headers: { authorization: `Bearer ${secret}` } });
  assert.equal(stillWorks.status, 200, "a key made before the lock keeps working");
  summary.lockedButRevocable = true;

  await page.getByRole("button", { name: "ألغِ" }).click();
  await page.getByTestId("confirm-accept").click(); // the app's own dialog
  await page.getByText("ملغى").waitFor();
  const after = await fetch(products, { headers: { authorization: `Bearer ${secret}` } });
  assert.equal(after.status, 401, "revoked");
  summary.revoked = true;

  assert.deepEqual(desk.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "api-keys-browser", ok: true, summary }, null, 2));
} finally {
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
