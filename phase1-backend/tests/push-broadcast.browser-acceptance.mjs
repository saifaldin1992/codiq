/**
 * ق-322 in a real browser — «إشعار للمتابعين».
 *
 *   The merchant finds it under «التسويق», sees the rules and how many followers it reaches,
 *   writes a message and sends it after the app's own confirmation. By day it is sent and the
 *   screen then says when the next one is allowed, with the message in the history; at night the
 *   server refuses it and the screen says why. No follower has a phone here, so nothing leaves
 *   for a real push service (the delivery itself: push-broadcast.integration).
 */
import assert from "node:assert/strict";
import { generateVAPIDKeys } from "web-push";
import { killTree } from "./helpers/child-process.mjs";
import { merchantDesk } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `pbcui${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const vapid = generateVAPIDKeys();
const { web, base } = startWebServer({
  port: 3312,
  dbUrl,
  env: { CODIQ_VAPID_PUBLIC_KEY: vapid.publicKey, CODIQ_VAPID_PRIVATE_KEY: vapid.privateKey },
});

let browser;
const summary = {};
try {
  await waitUntilUp(`${base}/api/health`);
  const desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  ({ browser } = desk);
  const { page } = desk;

  await page.getByRole("button", { name: "التسويق" }).first().click();
  await page.getByRole("button", { name: "إشعار المتابعين" }).first().click();
  await page.waitForURL((url) => url.pathname.endsWith("/marketing/push"));
  await page.getByTestId("push-broadcast").waitFor();
  await page.getByText("إشعار واحد في الأسبوع", { exact: false }).waitFor();
  assert.equal(
    (await page.getByTestId("push-broadcast-audience").textContent())?.trim(),
    "يصل إلى 0 متابع"
  );
  await page.getByText("لم ترسل إشعاراً بعد.").waitFor();
  summary.found = true;

  const send = page.getByTestId("push-broadcast-send");
  assert.equal(await send.isDisabled(), true, "nothing to send yet");
  await page.getByTestId("push-broadcast-body").fill("وصلت تشكيلة الشتاء");
  await send.click();
  await page.getByTestId("confirm-accept").click(); // the app's own dialog
  const hour = (new Date().getUTCHours() + 3) % 24;
  if (hour >= 9 && hour < 22) {
    await page.getByTestId("push-broadcast-next").waitFor();
    await page.getByText("وصلت تشكيلة الشتاء").waitFor();
    summary.sent = true;
  } else {
    await page.getByRole("alert").getByText("بين ٩ صباحاً و١٠ مساءً", { exact: false }).waitFor();
    summary.refusedAtNight = true;
  }

  assert.deepEqual(desk.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "push-broadcast-browser", ok: true, summary }, null, 2));
} finally {
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
