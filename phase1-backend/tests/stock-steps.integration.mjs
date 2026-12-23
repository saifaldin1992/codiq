/**
 * ق-479 (الشغلة 27) — the shelf says the right number at every step of an exchange, and a sale
 * already made at the till is always recorded.
 *
 *   1. a replacement holds its pieces; cancelled, it lets them go and the first piece stays with
 *      its customer;
 *   2. delivered, it takes its pieces off the shelf, and the ones it replaces wait in
 *      «فحص المرتجعات»;
 *   3. refused at the door, its own pieces wait there and nothing else does;
 *   4. an exchange after an exchange brings back what the customer held, once;
 *   5. a refund after an exchange brings back the replacement, not the piece returned before it;
 *   6. nothing digital waits for an inspection;
 *   7. a till sale of a product removed since is recorded, takes its stock, and the number stands
 *      when the product is restored; an option removed for good is recorded by its name;
 *   8. exchanges settled before this rule are brought to it once, and a second run changes nothing.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const { prisma, base, request, server } = await startTestApi("stock-steps-test-secret");
const testId = `steps-${Date.now()}`;
const REPAIR = "prisma/migrations/20261231996000_q479_exchange_stock/migration.sql";

try {
  const { signUp, addProduct } = firstDayStores({ prisma, base, request, testId });
  const store = await signUp("exchange", 1);
  const merchant = (path, body, method = "POST") =>
    request(`/merchant/stores/${store.slug}${path}`, { method, token: store.token, body });
  const ok = (answer, status = 200) => {
    assert.equal(answer.status, status, JSON.stringify(answer.payload));
    return answer.payload;
  };

  const email = `${testId}.buyer@codiq.test`;
  const buyer = ok(
    await request(`/store/${store.slug}/account/register`, {
      method: "POST",
      body: {
        phone: `0782${String(Date.now()).slice(-7)}`,
        email,
        password: "StepsShopper2026!",
        fullName: "سارة حسن",
      },
    }),
    201
  );
  const customer = await prisma.customer.findFirstOrThrow({ where: { storeId: store.id, email } });

  const defaultVariant = (productId) =>
    prisma.productVariant.findFirstOrThrow({ where: { productId, isDefault: true } });

  /** What the shelf holds, what open orders hold of it, and what waits for an inspection. */
  async function shelf(variantId) {
    const variant = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    const held = await prisma.inventoryReservation.aggregate({
      where: { variantId, status: "active", returnDisposition: "not_returned" },
      _sum: { quantity: true },
    });
    const { returns } = ok(await merchant("/inventory/returns", undefined, "GET"));
    return {
      stock: variant.stockQuantity,
      held: held._sum.quantity ?? 0,
      waiting: returns.filter((row) => row.sku === variant.sku).map((row) => row.orderNumber),
    };
  }

  async function move(orderId, ...steps) {
    for (const toStatus of steps) {
      const { version } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: orderId } });
      const returnReason = toStatus === "returned" ? "late_delivery" : undefined;
      ok(
        await merchant(`/orders/${orderId}/status`, {
          toStatus,
          expectedVersion: version,
          ...(returnReason ? { returnReason } : {}),
        })
      );
    }
  }
  const TO_DOOR = ["processing", "preparation", "out_for_delivery"];

  let seq = 0;
  async function delivered(variant, quantity) {
    seq += 1;
    const order = await prisma.storeOrder.create({
      data: {
        storeId: store.id,
        customerId: customer.id,
        orderNumber: `ST-${seq}`,
        status: "new",
        source: "storefront",
        customerName: "سارة حسن",
        recipientPhone: "07820000004",
        shippingGovernorate: "بغداد",
        shippingAddressLine1: "شارع 1",
        subtotalIqd: 20000 * quantity,
        totalIqd: 20000 * quantity,
        items: {
          create: {
            productId: variant.productId,
            variantId: variant.id,
            sku: variant.sku,
            productName: "قميص",
            quantity,
            unitPriceIqd: 20000,
            lineTotalIqd: 20000 * quantity,
          },
        },
        inventoryReservations: {
          create: { productId: variant.productId, variantId: variant.id, quantity },
        },
      },
    });
    await move(order.id, ...TO_DOOR, "completed");
    return order;
  }

  async function ask(orderId, kind) {
    const path = `/store/${store.slug}/account/orders/${orderId}/returns`;
    const asked = await request(path, {
      method: "POST",
      token: buyer.accessToken,
      body: { reason: "المقاس صغير", kind },
    });
    return ok(asked, 201).request.id;
  }
  const approve = async (id) =>
    ok(await merchant(`/returns/${id}/decision`, { approve: true })).request;
  const exchange = async (orderId) => {
    const { exchangeOrderId } = await approve(await ask(orderId, "exchange"));
    return prisma.storeOrder.findUniqueOrThrow({ where: { id: exchangeOrderId } });
  };
  /** The merchant looks at everything that waits and puts it back. */
  async function putBack() {
    const { returns } = ok(await merchant("/inventory/returns", undefined, "GET"));
    for (const row of returns)
      ok(
        await merchant(`/inventory/returns/${row.id}/resolve`, {
          restockQty: row.quantity,
          writeOffQty: 0,
        })
      );
  }

  const shirt = await addProduct(store, { stockQuantity: 10 });
  const variant = await defaultVariant(shirt.id);
  const order = await delivered(variant, 2);
  assert.deepEqual(await shelf(variant.id), { stock: 8, held: 0, waiting: [] }, "2 of 10 sold");

  // 1. Held, then cancelled.
  const cancelled = await exchange(order.id);
  assert.deepEqual(await shelf(variant.id), { stock: 8, held: 2, waiting: [] }, "2 held");
  await move(cancelled.id, "cancelled");
  assert.deepEqual(
    await shelf(variant.id),
    { stock: 8, held: 0, waiting: [] },
    "ق-479: a cancelled replacement lets its pieces go, and nothing came back"
  );

  // 2. Delivered: two went out, two came in.
  const first = await exchange(order.id);
  await move(first.id, ...TO_DOOR, "completed");
  assert.deepEqual(
    await shelf(variant.id),
    { stock: 6, held: 0, waiting: [order.orderNumber] },
    "ق-479: the replacement left the shelf and the first pieces wait for the inspection"
  );
  await putBack();
  assert.deepEqual(await shelf(variant.id), { stock: 8, held: 0, waiting: [] }, "back on sale");

  // 3. Refused at the door.
  const refused = await exchange(order.id);
  await move(refused.id, ...TO_DOOR, "returned");
  const door = await shelf(variant.id);
  assert.deepEqual([door.stock, door.waiting], [8, [refused.orderNumber]], "only what came back");
  await putBack();
  assert.deepEqual(await shelf(variant.id), { stock: 8, held: 0, waiting: [] }, "nothing lost");

  // 4. A replacement replaced.
  const second = await exchange(first.id);
  await move(second.id, ...TO_DOOR, "completed");
  assert.deepEqual(
    await shelf(variant.id),
    { stock: 6, held: 0, waiting: [first.orderNumber] },
    "ق-479: what comes back is what the customer held, and once"
  );
  await putBack();

  // 5. And at last a refund of the first order.
  await approve(await ask(order.id, "refund"));
  assert.deepEqual(
    await shelf(variant.id),
    { stock: 8, held: 0, waiting: [second.orderNumber] },
    "ق-479: a refund brings back the piece the customer holds"
  );
  await putBack();
  assert.deepEqual(await shelf(variant.id), { stock: 10, held: 0, waiting: [] }, "all ten back");

  // 6. A file is not handed back.
  const book = await addProduct(store, { name: "كتاب رقمي", stockQuantity: 10 });
  const page = await defaultVariant(book.id);
  await prisma.product.update({
    where: { id: book.id },
    data: { digitalKind: "content", digitalContent: "https://codiq.test/book" },
  });
  const sold = await delivered(page, 1);
  const again = await exchange(sold.id);
  await move(again.id, ...TO_DOOR, "completed");
  assert.deepEqual((await shelf(page.id)).waiting, [], "ق-479: nothing digital is inspected");

  // 7. The till.
  const { device } = ok(await merchant("/pos/devices", { label: "كاشير" }), 201);
  const ring = (variantId, quantity, name) =>
    merchant("/pos/tickets", {
      deviceId: device.id,
      ticketId: randomUUID(),
      lines: [{ variantId, quantity, unitPriceIqd: 20000, ...(name ? { name } : {}) }],
      discountIqd: 0,
      totalIqd: 20000 * quantity,
      deviceReportedAt: new Date().toISOString(),
    });
  const cap = await addProduct(store, { name: "قبعة", stockQuantity: 5 });
  const capVariant = await defaultVariant(cap.id);
  ok(await merchant(`/catalog/products/${cap.id}`, undefined, "DELETE"));
  const late = ok(await ring(capVariant.id, 2), 201);
  assert.deepEqual(late.shortfalls, [], "five on the shelf cover two");
  const lines = await prisma.orderItem.findMany({ where: { orderId: late.order.id } });
  assert.deepEqual([lines[0].productName, lines[0].quantity], ["قبعة", 2]);
  assert.equal((await shelf(capVariant.id)).stock, 3, "ق-479: what was sold left the shelf");
  const more = ok(await ring(capVariant.id, 4), 201);
  assert.deepEqual(more.shortfalls, [{ variantId: capVariant.id, shortfallQty: 1 }]);
  ok(await merchant(`/trash/product/${cap.id}/restore`, {}));
  assert.equal(
    (await prisma.product.findUniqueOrThrow({ where: { id: cap.id } })).stockQuantity,
    0,
    "ق-479: restored, the product comes back with the number the sales left"
  );
  const size = ok(
    await merchant(`/catalog/products/${cap.id}/variants`, {
      name: "كبير",
      priceIqd: 20000,
      stockQuantity: 3,
    }),
    201
  ).variant;
  ok(await merchant(`/catalog/products/${cap.id}/variants/${size.id}`, undefined, "DELETE"), 204);
  const gone = ok(await ring(size.id, 1, "قبعة — كبير"), 201);
  const [kept] = await prisma.orderItem.findMany({ where: { orderId: gone.order.id } });
  assert.deepEqual(
    [kept.productName, kept.variantId, kept.lineTotalIqd, gone.shortfalls],
    ["قبعة — كبير", null, 20000, []],
    "ق-479: an option removed for good is recorded by the name the till printed"
  );
  const unknown = await ring(randomUUID(), 1);
  assert.equal(
    unknown.payload?.error?.code,
    "VARIANT_NOT_FOUND",
    "no product and no name: refused"
  );

  // 8. What is already in the table.
  const old = await addProduct(store, { name: "قديم", stockQuantity: 10 });
  const oldVariant = await defaultVariant(old.id);
  for (const status of ["cancelled", "rejected", "returned", "completed", "new"]) {
    seq += 1;
    await prisma.storeOrder.create({
      data: {
        storeId: store.id,
        customerId: customer.id,
        orderNumber: `OLD-${status}`,
        status,
        source: "exchange",
        customerName: "سارة حسن",
        recipientPhone: "07820000004",
        totalIqd: 0,
        inventoryReservations: {
          create: { productId: old.id, variantId: oldVariant.id, quantity: 1 },
        },
      },
    });
  }
  const repair = readFileSync(REPAIR, "utf8");
  const run = () =>
    prisma.$transaction(async (tx) => {
      for (const statement of repair.split(/;\s*$/m).filter((part) => /^\s*\w/m.test(part)))
        await tx.$executeRawUnsafe(statement);
    });
  const settled = { stock: 9, held: 1, waiting: ["OLD-returned"] };
  await run();
  assert.deepEqual(await shelf(oldVariant.id), settled, "ق-479: each settled as its order ended");
  await run();
  assert.deepEqual(await shelf(oldVariant.id), settled, "ق-479: once");
  const moves = await prisma.inventoryMovement.findMany({
    where: { variantId: oldVariant.id, delta: { lt: 0 } },
  });
  assert.deepEqual(
    moves.map((row) => row.delta),
    [-1],
    "the one that left is in the trail"
  );

  console.log(JSON.stringify({ stockSteps: "ok" }));
} finally {
  await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
}
