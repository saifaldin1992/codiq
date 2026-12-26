/**
 * ق-533 — the stock of every size: on hand, reserved, left to sell.
 *
 *   1. Each size is a line, and what is left is what is on hand less what open orders hold; a
 *      page never splits a product, and pages add up to the whole.
 *   2. A search finds a product by its name, its size or its code; «low» and «out» go by what is
 *      left, not by what is on hand.
 *   3. The number on hand cannot go under what is reserved; raising it is always allowed.
 *   4. A change is written in the movements with the name of who made it, and the movements are
 *      found by a word, a product that is gone included.
 *   5. The file holds every line. Another store reads none of it.
 *
 * Run: pnpm stock-table:test
 */
import assert from "node:assert/strict";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { hireInRole, sellLines } from "./helpers/order-staff.mjs";
import { readXlsx } from "../src/services/product-sheet/xlsx.ts";

const testId = `stock-${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "stock-table-test-secret-only-not-for-production"
);
const { signUp } = firstDayStores({ prisma, base, request, testId });

try {
  const a = await signUp("a", 1);
  const b = await signUp("b", 2);
  const { id: storeId } = await prisma.store.findUniqueOrThrow({ where: { slug: a.slug } });
  const ask = (method, path, body, token = a.token) =>
    request(`/merchant/stores/${a.slug}${path}`, { method, token, body });
  const add = async (name, stockQuantity) => {
    const body = { name, priceIqd: 25000, isActive: true, stockQuantity };
    const made = await ask("POST", "/catalog/products", body);
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    return made.payload.product;
  };
  const lines = async (query = "") => {
    const answer = await ask("GET", `/inventory/table?limit=100${query}`);
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload.lines;
  };
  const seen = (rows) =>
    rows.map((row) => [row.option, row.stockQuantity, row.reserved, row.available]);

  const plain = await add("شاحن سريع", 40);
  const soldOut = await add("حزام جلد", 0);
  const shirt = await add("قميص كتان", 0);
  const combinations = [
    ["S", 9],
    ["M", 5],
    ["L", 2],
  ].map(([size, stockQuantity]) => ({ size, stockQuantity, priceIqd: 25000, isActive: true }));
  const made = await ask("PUT", `/catalog/products/${shirt.id}/options`, { combinations });
  assert.equal(made.status, 200, JSON.stringify(made.payload));
  const [small, medium, large] = made.payload.variants;

  // 1. Three pieces of S and all five of M are promised; what a cancelled order held is free.
  const hold = async (variant, quantity, status) => {
    const line = { product: shirt, variantId: variant.id, quantity, unitPriceIqd: 25000 };
    const order = { storeId, orderNumber: `${variant.id.slice(0, 8)}-${status}` };
    const { id } = await sellLines(prisma, { ...order, status: "new" }, [line]);
    const one = { storeId, orderId: id, productId: shirt.id, variantId: variant.id };
    await prisma.inventoryReservation.create({ data: { ...one, quantity, status } });
  };
  await hold(small, 3, "active");
  await hold(small, 4, "released");
  await hold(medium, 5, "active");
  const all = await lines();
  assert.equal(all.length, 5);
  assert.deepEqual(
    seen(all.filter((row) => row.productId === shirt.id)).map((row) => row.slice(1)),
    [
      [9, 3, 6],
      [5, 5, 0],
      [2, 0, 2],
    ]
  );
  assert.ok(all.filter((row) => row.productId === shirt.id).every((row) => row.option));
  assert.deepEqual(seen(all.filter((row) => row.productId === plain.id)), [[null, 40, 0, 40]]);
  const walked = [];
  let cursor = "";
  do {
    const page = await ask("GET", `/inventory/table?limit=1${cursor}`);
    assert.equal(new Set(page.payload.lines.map((row) => row.productId)).size, 1);
    walked.push(...page.payload.lines);
    cursor = page.payload.nextCursor && `&cursor=${page.payload.nextCursor}`;
  } while (cursor);
  assert.deepEqual(walked, all, "a page never splits a product");

  // 2.
  const q = (text) => `&q=${encodeURIComponent(text)}`;
  assert.equal((await lines(q("كتان"))).length, 3);
  assert.deepEqual(seen(await lines(q(soldOut.sku))), [[null, 0, 0, 0]]);
  assert.deepEqual(
    seen(await lines(q(`كتان ${large.name}`))).map((row) => row[3]),
    [2]
  );
  const ids = async (show) => (await lines(`&show=${show}`)).map((row) => row.variantId).sort();
  assert.deepEqual(await ids("low"), [large.id]);
  const none = all.find((row) => row.productId === soldOut.id).variantId;
  assert.deepEqual(await ids("out"), [medium.id, none].sort(), "five on hand, none to sell");

  // 3.
  const set = (variant, stockQuantity, expectedStockQuantity, token) =>
    ask(
      "POST",
      `/catalog/products/${shirt.id}/variants/${variant.id}/inventory`,
      { stockQuantity, expectedStockQuantity, reason: "stock_table" },
      token
    );
  const under = await set(small, 2, 9);
  assert.equal(under.status, 409, JSON.stringify(under.payload));
  assert.equal(under.payload.error.code, "STOCK_RESERVED");
  assert.equal((await set(small, 3, 9)).status, 200, "down to what is reserved");
  await prisma.productVariant.update({ where: { id: medium.id }, data: { stockQuantity: 1 } });
  assert.equal((await set(medium, 3, 1)).status, 200, "up, though still under what is reserved");

  // 4.
  const who = { slug: a.slug, token: a.token, testId, tag: "keeper", roleCode: "store_manager" };
  const keeper = await hireInRole(request, base, who);
  assert.equal((await set(small, 7, 3, keeper.token)).status, 200);
  const moves = async (query = "") => {
    const answer = await ask("GET", `/inventory/movements?limit=50${query}`);
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload.movements;
  };
  const [his, mine] = (await moves(q("كتان"))).filter((row) => row.variantSku === small.sku);
  assert.deepEqual([his.delta, his.by], [4, { kind: "staff", name: "موظف الطلبات" }]);
  assert.deepEqual([mine.delta, mine.by], [-6, { kind: "merchant", name: null }]);
  assert.ok((await moves(q("حزام"))).every((row) => row.productId === soldOut.id));
  assert.deepEqual(await moves(q("لا يوجد هذا")), []);
  await prisma.product.delete({ where: { id: plain.id } });
  const gone = await moves(q("شاحن"));
  assert.ok(gone.length && gone.every((row) => row.productId === null), "found though deleted");

  // 5.
  const file = await fetch(`${base}/merchant/stores/${a.slug}/inventory/table.xlsx`, {
    headers: { authorization: `Bearer ${a.token}` },
  });
  assert.equal(file.status, 200);
  const sheet = await readXlsx(Buffer.from(await file.arrayBuffer()), 100);
  const rows = sheet.map((row) => row.cells);
  assert.equal(rows.length, 5, "a heading and the four lines left");
  assert.deepEqual(rows[0].slice(3), ["الموجود", "المحجوز", "المتاح"]);
  assert.deepEqual(rows.find((row) => row[2] === small.sku).slice(3), ["7", "3", "4"]);
  assert.equal((await ask("GET", "/inventory/table", undefined, b.token)).status, 403);
  assert.equal((await ask("GET", "/inventory/table.xlsx", undefined, b.token)).status, 403);
  console.log(JSON.stringify({ suite: "stock-table", ok: true }));
} finally {
  server.close();
  await prisma.$disconnect();
}
