/**
 * Ideas study ع-1 (decision ق-287) — the delivery stages a store uses, from one fixed list:
 *
 *   the list carries «تمّ التجهيز» (`prepared`) beside the five stages that were there; every stage
 *   is in use until the merchant hides it; a hidden stage is not offered on the order and cannot
 *   be set (409), while clearing the stage still works; an order already AT a stage the merchant
 *   hides later still shows it; an unknown code is refused (422); the orders list carries each
 *   row's stage and filters by it — only orders being prepared or out, never a finished order
 *   holding an old stage — and accepts every code the module lists (the two lists cannot drift).
 *
 * Run: pnpm order-stages:test
 */
import assert from "node:assert/strict";
import {
  merchantOrders,
  merchantWithOneStore,
  storeOrderMaker,
} from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `ostage-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "order-stages-test-secret-only-not-for-production"
);

try {
  const { token, ...store } = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "m",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "OrderStagesPass!2026",
  });
  const settings = `/merchant/stores/${store.slug}/settings/delivery-stages`;

  const make = storeOrderMaker(prisma, store.id, testId);
  const order = (status, deliveryStage = null) => make({ status, deliveryStage });
  const packed = await order("preparation");
  const out = await order("out_for_delivery");
  const stuck = await order("out_for_delivery", "postponed");
  const finished = await order("completed", "prepared"); // an old stage left on a finished order

  const first = await request(settings, { token });
  assert.equal(first.status, 200, JSON.stringify(first.payload));
  const codes = first.payload.stages.map((stage) => stage.code);
  assert.equal(codes[0], "prepared", "«تمّ التجهيز» heads the list");
  assert.equal(first.payload.stages[0].label, "تمّ التجهيز");
  assert.equal(codes.length, 7);
  // ق-320: «مؤجّل» is two stages now — the customer asked to wait, or the courier could not deliver.
  const labelOf = (code) => first.payload.stages.find((stage) => stage.code === code)?.label;
  assert.equal(labelOf("postponed"), "أجّل الزبون");
  assert.equal(labelOf("undeliverable"), "تعذّر التسليم");
  assert.ok(
    first.payload.stages.every((stage) => stage.enabled),
    "every stage until hidden"
  );

  const stageOf = (id, stage) =>
    request(`/merchant/stores/${store.slug}/orders/${id}/delivery-stage`, {
      method: "PUT",
      token,
      body: { stage },
    });
  const failed = await stageOf(out.id, "undeliverable");
  assert.equal(failed.status, 200, JSON.stringify(failed.payload));
  assert.equal(failed.payload.order?.deliveryStage ?? failed.payload.deliveryStage, "undeliverable");
  assert.equal((await stageOf(out.id, null)).status, 200, "and cleared again");
  const packedNow = await stageOf(packed.id, "prepared");
  assert.equal(packedNow.status, 200, JSON.stringify(packedNow.payload));
  assert.equal(packedNow.payload.deliveryStage, "prepared");

  const hide = await request(settings, {
    method: "PUT",
    token,
    body: { hidden: ["postponed", "on_the_way"] },
  });
  assert.equal(hide.status, 200, JSON.stringify(hide.payload));
  const enabled = Object.fromEntries(hide.payload.stages.map((s) => [s.code, s.enabled]));
  assert.equal(enabled.postponed, false);
  assert.equal(enabled.on_the_way, false);
  assert.equal(enabled.prepared, true);

  const refused = await stageOf(out.id, "postponed");
  assert.equal(refused.status, 409, JSON.stringify(refused.payload));
  assert.equal(refused.payload.error?.code ?? refused.payload.code, "DELIVERY_STAGE_HIDDEN");
  const allowed = await stageOf(out.id, "with_courier");
  assert.equal(allowed.status, 200, JSON.stringify(allowed.payload));
  const offered = allowed.payload.deliveryStages.map((stage) => stage.code);
  assert.ok(!offered.includes("postponed"), "a hidden stage is not offered");
  assert.ok(!offered.includes("on_the_way"));

  const stuckView = await request(`/merchant/stores/${store.slug}/orders/${stuck.id}/market`, {
    token,
  });
  assert.equal(stuckView.status, 200, JSON.stringify(stuckView.payload));
  assert.ok(
    stuckView.payload.deliveryStages.some((stage) => stage.code === "postponed"),
    "an order already at a stage hidden later still names it"
  );
  const cleared = await stageOf(stuck.id, null);
  assert.equal(cleared.status, 200, "clearing the stage is always allowed");

  const unknown = await request(settings, { method: "PUT", token, body: { hidden: ["lost"] } });
  assert.equal(unknown.status, 422, JSON.stringify(unknown.payload));

  const list = (params) => merchantOrders(request, { slug: store.slug, token }, params);
  const rows = await list({});
  assert.equal(rows.find((row) => row.id === packed.id).deliveryStage, "prepared", "row stage");
  assert.deepEqual(
    (await list({ stage: "prepared" })).map((row) => row.id),
    [packed.id],
    "a finished order holding an old stage is not «تمّ التجهيز»"
  );
  assert.deepEqual(
    (await list({ stage: "with_courier", status: "out_for_delivery" })).map((row) => row.id),
    [out.id],
    "the stage and the status tab combine"
  );
  assert.equal((await list({ stage: "with_courier", status: "preparation" })).length, 0);
  for (const code of codes) await list({ stage: code }); // every listed code is a known filter
  const badStage = await request(`/merchant/stores/${store.slug}/orders?stage=lost`, { token });
  assert.equal(badStage.status, 422, JSON.stringify(badStage.payload));

  const board = await request(`/merchant/stores/${store.slug}/order-status-counts`, { token });
  assert.equal(board.status, 200, JSON.stringify(board.payload));
  assert.deepEqual(
    board.payload.deliveryStages.filter((stage) => stage.enabled).map((stage) => stage.code),
    ["prepared", "at_warehouse", "with_courier", "undeliverable", "returning"],
    "the list filter offers the stages in use"
  );
  assert.equal(board.payload.deliveryStages.length, 7, "every label, for the row badges");
  assert.ok(finished.id);

  console.log(JSON.stringify({ suite: "order-stages", status: "passed", stages: codes }));
} finally {
  server.close();
  await prisma.$disconnect();
}
