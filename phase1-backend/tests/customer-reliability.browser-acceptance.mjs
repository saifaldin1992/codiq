/**
 * ق-365 in a real browser — «موثوقيّة الزبون» and the return reason.
 *
 *   1. The menu does not list it before the lawyer's answer (ق-407); at its address, on a plan
 *      that does not open it, the screen stays, greyed under «ترقية».
 *   2. On the top plan the merchant types a phone (07…) and sees its percentage and level.
 *   3. The order's page carries the same card beside an order from that phone.
 *   4. «نقل إلى مرتجعة» asks for a reason from the list first; the order comes back with it.
 *   5. The order's status history shows that reason, in words, on the return's line.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { merchantDesk } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `crlui${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3297, dbUrl });

let browser;
const summary = {};
try {
  await waitUntilUp(`${base}/api/health`);
  const desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  ({ browser } = desk);
  const { page, store } = desk;

  // ---------- 1. not in the menu; shut on this plan ----------
  await page.getByRole("button", { name: "الزبائن", exact: true }).first().click();
  await page.getByRole("button", { name: "كلّ الزبائن" }).first().waitFor();
  assert.equal(await page.getByRole("button", { name: "فحص رقم الزبون" }).count(), 0);
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard/reliability`);
  await page.getByTestId("plan-gate-customer_reliability").waitFor();
  summary.gated = true;

  // ---------- 2. the top plan opens it ----------
  const pro = await prisma.plan.findUniqueOrThrow({ where: { code: "pro" } });
  const version = await prisma.planVersion.findFirstOrThrow({
    where: { planId: pro.id },
    orderBy: { version: "desc" },
  });
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  await prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { planId: pro.id, planVersionId: version.id },
  });
  const phone = `+96477${String(Date.now()).slice(-8)}`;
  const customer = await prisma.customer.create({
    data: { storeId: store.id, fullName: "زبون", isGuest: true, phone, phoneNormalized: phone },
  });
  let seq = 0;
  const placed = async (status, events) => {
    seq += 1;
    const order = await prisma.storeOrder.create({
      data: {
        storeId: store.id,
        customerId: customer.id,
        orderNumber: `${runId}-${seq}`,
        status,
        source: "storefront",
        customerName: "زبون",
        subtotalIqd: 10000,
        totalIqd: 10000,
      },
    });
    for (const [fromStatus, toStatus, reasonCode] of events)
      await prisma.orderStatusEvent.create({
        data: {
          storeId: store.id,
          orderId: order.id,
          fromStatus,
          toStatus,
          actorKind: "system",
          reasonCode,
        },
      });
    return order;
  };
  for (let i = 0; i < 3; i += 1) await placed("completed", [["out_for_delivery", "completed"]]);
  await placed("returned", [["out_for_delivery", "returned", "refused_at_door"]]);
  await page.reload();
  await page.getByTestId("customer-reliability").waitFor();
  await page.getByTestId("reliability-phone").fill(`0${phone.slice(4)}`);
  await page.getByTestId("reliability-check").click();
  const card = page.getByTestId("reliability-card");
  await card.waitFor();
  assert.equal(await card.getAttribute("data-level"), "caution", "3 taken of 4 is 75%");
  assert.equal((await page.getByTestId("reliability-percent").textContent())?.trim(), "٧٥٪");
  await page.getByTestId("reliability-remaining").waitFor();
  summary.lookedUp = true;

  // ---------- 3 & 4. beside the order, and the return reason ----------
  const atDoor = await placed("out_for_delivery", []);
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard/orders/${atDoor.id}`);
  await page.getByTestId("reliability-card").waitFor();
  summary.besideOrder = true;
  await page.getByRole("button", { name: "نقل إلى «مرتجعة»" }).click();
  await page.getByTestId("return-reason").waitFor();
  assert.ok(await page.getByTestId("return-reason-confirm").isDisabled(), "no reason, no return");
  const offered = await page
    .getByTestId("return-reason-select")
    .locator("option")
    .allTextContents();
  assert.ok(offered.includes("لم يردّ الزبون على الهاتف"), JSON.stringify(offered));
  assert.ok(!offered.includes("غيّر الزبون رأيه بعد الاستلام"), "not a door reason");
  await page.getByTestId("return-reason-select").selectOption("unreachable");
  await page.getByTestId("return-reason-confirm").click();
  await page.getByText("مرتجعة").first().waitFor();
  const event = await prisma.orderStatusEvent.findFirstOrThrow({
    where: { orderId: atDoor.id, toStatus: "returned" },
  });
  assert.equal(event.reasonCode, "unreachable");
  summary.returnedWithReason = true;
  // 5. The order's history says why it came back, in words, on the return's line.
  const returnLine = page.getByTestId("status-event").filter({ hasText: "مرتجعة" });
  await returnLine.getByTestId("status-event-reason").waitFor();
  assert.match(
    await returnLine.getByTestId("status-event-reason").innerText(),
    /لم يردّ الزبون على الهاتف/
  );
  summary.reasonInHistory = true;

  assert.deepEqual(desk.errors, [], "no script errors");
  console.log(
    JSON.stringify({ suite: "customer-reliability-browser", ok: true, summary }, null, 2)
  );
} finally {
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
