/**
 * ق-365 — an order comes back with a reason chosen from a list, so it can be counted.
 *
 *   1. «→ returned» without a reason is refused (422 RETURN_REASON_REQUIRED) and nothing moves.
 *   2. A reason from the wrong stage is refused: «changed his mind» cannot happen at the door,
 *      «refused at the door» cannot happen after the hand-over (422 INVALID_RETURN_REASON).
 *   3. A free-typed reason is refused too — only the list's codes.
 *   4. With a reason, the order moves and the «→ returned» event carries it.
 *   5. The bulk action carries one reason for every order it moves.
 *
 * Run: pnpm return-reasons:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `rtrs-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "return-reasons-test-secret-only-not-for-production"
);

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "ReturnReasons!2026",
  });
  const customer = await prisma.customer.create({
    data: {
      storeId: store.id,
      fullName: "زبون الأسباب",
      isGuest: true,
      phone: `+96478${String(Date.now()).slice(-8)}`,
      phoneNormalized: `+96478${String(Date.now()).slice(-8)}`,
    },
  });
  let seq = 0;
  const order = async (status) => {
    seq += 1;
    return prisma.storeOrder.create({
      data: {
        storeId: store.id,
        customerId: customer.id,
        orderNumber: `${testId}-${seq}`,
        status,
        source: "storefront",
        customerName: "زبون الأسباب",
        subtotalIqd: 10000,
        totalIqd: 10000,
      },
    });
  };
  const codeOf = (answer) => answer.payload.error?.code;
  const path = (id) => `/merchant/stores/${store.slug}/orders/${id}/status`;
  const move = (made, body) =>
    request(path(made.id), {
      method: "POST",
      token: store.token,
      body: { toStatus: "returned", expectedVersion: made.version, ...body },
    });

  // ---------- 1. no reason ----------
  const atDoor = await order("out_for_delivery");
  const bare = await move(atDoor, {});
  assert.equal(bare.status, 422, JSON.stringify(bare.payload));
  assert.equal(codeOf(bare), "RETURN_REASON_REQUIRED", JSON.stringify(bare.payload));
  const still = await prisma.storeOrder.findUniqueOrThrow({ where: { id: atDoor.id } });
  assert.equal(still.status, "out_for_delivery");

  // ---------- 2 & 3. the wrong stage, and a typed reason ----------
  for (const returnReason of ["changed_mind", "رفض لأنّه لا يريد", "return_request "]) {
    const wrong = await move(atDoor, { returnReason });
    assert.equal(wrong.status, 422, `${returnReason}: ${JSON.stringify(wrong.payload)}`);
    assert.equal(codeOf(wrong), "INVALID_RETURN_REASON", returnReason);
  }
  const delivered = await order("completed");
  const lateDoor = await move(delivered, { returnReason: "refused_at_door" });
  assert.equal(lateDoor.status, 422, JSON.stringify(lateDoor.payload));
  assert.equal(codeOf(lateDoor), "INVALID_RETURN_REASON");

  // ---------- 4. with a reason ----------
  const refused = await move(atDoor, { returnReason: "refused_at_door" });
  assert.equal(refused.status, 200, JSON.stringify(refused.payload));
  const regret = await move(delivered, { returnReason: "changed_mind" });
  assert.equal(regret.status, 200, JSON.stringify(regret.payload));
  const reasonOf = async (orderId) =>
    (
      await prisma.orderStatusEvent.findFirstOrThrow({
        where: { orderId, toStatus: "returned" },
      })
    ).reasonCode;
  assert.equal(await reasonOf(atDoor.id), "refused_at_door");
  assert.equal(await reasonOf(delivered.id), "changed_mind");

  // ---------- 5. the bulk action ----------
  const one = await order("out_for_delivery");
  const two = await order("out_for_delivery");
  const bulkPath = `/merchant/stores/${store.slug}/orders/bulk-status`;
  const items = [{ orderId: one.id }, { orderId: two.id }];
  const bareBulk = await request(bulkPath, {
    method: "POST",
    token: store.token,
    body: { toStatus: "returned", orders: items },
  });
  assert.ok(
    bareBulk.status === 422 || bareBulk.payload.results?.every((r) => !r.ok),
    JSON.stringify(bareBulk.payload)
  );
  const bulk = await request(bulkPath, {
    method: "POST",
    token: store.token,
    body: { toStatus: "returned", orders: items, returnReason: "unreachable" },
  });
  assert.equal(bulk.status, 200, JSON.stringify(bulk.payload));
  assert.equal(await reasonOf(one.id), "unreachable");
  assert.equal(await reasonOf(two.id), "unreachable");
  console.log("return-reasons: ok");
} finally {
  server.close();
  await prisma.$disconnect();
}
