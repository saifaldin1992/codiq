/**
 * ق-331 in a real browser — «روابط الإشعار».
 *
 *   The owner finds it under «الإعدادات», adds an https address for new orders; the signing
 *   secret is shown once and a reload no longer shows it. «أرسل تجربة» says it did not arrive
 *   (the address is on .invalid, a name that never resolves). A stopped address reads
 *   «متوقّف» and «شغّله من جديد» brings it back; «احذف» asks first.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { openFromMenu } from "./helpers/browser-session.mjs";
import { topPlanDesk } from "./helpers/top-plan-desk.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `whkui${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3313, dbUrl });
const address = "https://hooks.codiq-test.invalid/orders";

let browser;
const summary = {};
try {
  await waitUntilUp(`${base}/api/health`);
  const desk = await topPlanDesk(prisma, base, runId);
  ({ browser } = desk);
  const { page, store } = desk;

  const beside = ["الربط والتكامل", "/settings/api-keys", "api-keys"]; // the first of two tabs
  await openFromMenu(page, "الإعدادات", ...beside);
  await page.getByRole("link", { name: "روابط الإشعار" }).click();
  await page.getByText("لا روابط بعد.").waitFor();
  await page.getByTestId("webhook-url").fill(address);
  await page.getByTestId("webhook-event-order.status_changed").check();
  await page.getByTestId("webhook-add").click();
  const shown = page.getByTestId("webhook-secret");
  await shown.waitFor();
  const secret = (await shown.locator("code").textContent())?.trim() ?? "";
  assert.match(secret, /^whsec_[A-Za-z0-9_-]{43}$/);
  await page.getByText(address).waitFor();
  const saved = await prisma.storeWebhook.findFirstOrThrow({ where: { storeId: store.id } });
  assert.deepEqual([...saved.events].sort(), ["order.created", "order.status_changed"]);
  summary.added = true;

  await page.reload();
  await page.getByText(address).waitFor();
  assert.equal(await page.getByTestId("webhook-secret").count(), 0, "shown once only");
  assert.equal(await page.getByText(secret).count(), 0);

  await page.getByTestId("webhook-ping").click();
  await page.getByText(/لم تصل التجربة/).waitFor();
  summary.ping = true;

  // ق-568: what was lost is said while it works; once stopped, the top bar leads here.
  await prisma.storeWebhook.update({ where: { id: saved.id }, data: { lostInARow: 2 } });
  await page.reload();
  await page.getByTestId("webhook-lost").getByText("آخر رسالتين لم تصلا").waitFor();
  await prisma.storeWebhook.update({ where: { id: saved.id }, data: { disabledAt: new Date() } });
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard`);
  await page.getByTestId("top-attention").click();
  await page.getByRole("menuitem", { name: "روابط إشعار متوقفة" }).click();
  await page.getByText("متوقّف بعد فشل متكرّر").waitFor();
  await page.getByRole("button", { name: "شغّله من جديد" }).click();
  await page.getByText("يعمل", { exact: true }).waitFor();
  summary.enabled = true;

  await page.getByRole("button", { name: "احذف" }).click();
  await page.getByTestId("confirm-accept").click();
  await page.getByText("لا روابط بعد.").waitFor();
  assert.equal(await prisma.storeWebhook.count({ where: { storeId: store.id } }), 0);
  summary.deleted = true;

  assert.deepEqual(desk.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "webhooks-browser", ok: true, summary }, null, 2));
} finally {
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
