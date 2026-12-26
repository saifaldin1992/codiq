/**
 * ق-534 — counting the shelf.
 *
 *   1. A count holds every size of a category and its branches, or of the whole store; one is open
 *      at a time. Goods with no shelf are not in it. Codiq's own number is not shown while counting.
 *   2. What is counted is kept, and differs by what Codiq held on the shelf then: what a courier
 *      already took is not missing.
 *   3. Nothing changes before he agrees. Then the difference is added to the stock of now: what
 *      was sold meanwhile stays sold, what was not counted stays, and each correction is written
 *      in the movements with its reason and his name.
 *   4. A line that would go under what open orders hold is left and named. A number typed by hand
 *      since asks for its line to be counted again.
 *   5. A count that ended takes nothing more; a cancelled one changed nothing. Its report is a file.
 *   6. Another store, and an employee without the stock, are refused.
 *
 * Run: pnpm stock-count:test
 */
import assert from "node:assert/strict";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { hireInRole, sellLines } from "./helpers/order-staff.mjs";
import { readXlsx } from "../src/services/product-sheet/xlsx.ts";

const testId = `count-${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "stock-count-test-secret-only-not-for-production"
);
const { signUp } = firstDayStores({ prisma, base, request, testId });

try {
  const a = await signUp("a", 1);
  const b = await signUp("b", 2);
  const ask = (method, path, body, token = a.token) =>
    request(`/merchant/stores/${a.slug}${path}`, { method, token, body });
  const done = async (status, asked) => {
    const answer = await asked;
    assert.equal(answer.status, status, JSON.stringify(answer.payload));
    return answer.payload;
  };
  const shelf = async (name, parentId) =>
    (await done(201, ask("POST", "/catalog/categories", { name, parentCategoryId: parentId })))
      .category.id;
  const clothes = await shelf("ملابس", null);
  const shirts = await shelf("قمصان", clothes);
  const scents = await shelf("عطور", null);
  const add = async (name, stockQuantity, categoryId) => {
    const body = { name, priceIqd: 25000, isActive: true, stockQuantity, categoryId };
    const { product } = await done(201, ask("POST", "/catalog/products", body));
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { productId: product.id },
    });
    return { product, id: variant.id };
  };
  const linen = await add("قميص كتان", 9, shirts);
  const cotton = await add("قميص قطن", 5, shirts);
  const jeans = await add("بنطلون جينز", 6, clothes);
  const belt = await add("حزام جلد", 4, clothes);
  const perfume = await add("عطر ليالي", 7, scents);
  const card = await add("بطاقة هدية", 3, clothes);
  await prisma.product.update({ where: { id: card.product.id }, data: { digitalKind: "codes" } });
  const stock = async (one) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id: one.id } })).stockQuantity;
  const hold = async (one, quantity, status) => {
    const line = { product: one.product, variantId: one.id, quantity, unitPriceIqd: 25000 };
    const orderNumber = `${one.id.slice(0, 8)}-${status}`;
    const { id } = await sellLines(prisma, { storeId: a.id, orderNumber, status }, [line]);
    const ids = { storeId: a.id, orderId: id, productId: one.product.id, variantId: one.id };
    await prisma.inventoryReservation.create({ data: { ...ids, quantity, status: "active" } });
  };

  // 1.
  assert.equal((await done(200, ask("GET", "/inventory/count"))).count, null);
  const start = (categoryId) => ask("POST", "/inventory/counts", { categoryId });
  const empty = await shelf("قسم فارغ", null);
  await done(422, start(empty));
  assert.equal((await done(200, ask("GET", "/inventory/count"))).count, null, "none was left open");
  const { count } = await done(201, start(clothes));
  assert.deepEqual([count.categoryName, count.lines, count.counted], ["ملابس", 4, 0]);
  assert.equal((await done(409, start(null))).error.code, "COUNT_ALREADY_OPEN");
  const at = `/inventory/counts/${count.id}`;
  const { lines } = await done(200, ask("GET", `${at}/lines?limit=100`));
  assert.deepEqual(
    lines.map((line) => line.name).sort(),
    ["بنطلون جينز", "حزام جلد", "قميص قطن", "قميص كتان"],
    "the category and its branch, without the codes"
  );
  assert.ok(
    lines.every((line) => !("onShelf" in line) && !("stockQuantity" in line)),
    "he does not see Codiq's number while he counts"
  );
  const first = await done(200, ask("GET", `${at}/lines?limit=3`));
  const rest = await done(200, ask("GET", `${at}/lines?limit=3&cursor=${first.nextCursor}`));
  assert.deepEqual([...first.lines, ...rest.lines], lines);
  const scanned = await done(200, ask("GET", `${at}/lines?q=${lines[1].sku}`));
  assert.deepEqual(scanned.lines, [lines[1]], "found by its code");

  // 2. Two linen shirts are with a courier and one cotton shirt waits in the shop.
  await hold(linen, 2, "out_for_delivery");
  await hold(cotton, 4, "processing");
  const write = (one, counted) => ask("PUT", `${at}/lines/${one.id}`, { counted });
  await done(200, write(linen, 7));
  await done(200, write(jeans, 4));
  await done(200, write(jeans, null));
  assert.equal((await done(200, ask("GET", `${at}/lines?left=true`))).lines.length, 3);
  await done(200, write(jeans, 4));
  await done(200, write(cotton, 2));
  await done(404, write(perfume, 1));
  await done(422, write(jeans, -1));
  const kept = (await done(200, ask("GET", "/inventory/count"))).count;
  assert.deepEqual(
    [kept.counted, kept.matched, kept.different, kept.missing, kept.extra],
    [3, 1, 2, 5, 0],
    "the two with the courier are not missing"
  );
  const { differences } = await done(200, ask("GET", `${at}/differences`));
  const gaps = differences.map((one) => [one.name, one.onShelf, one.counted, one.reason]);
  assert.deepEqual(gaps.sort(), [
    ["بنطلون جينز", 6, 4, "unknown"],
    ["قميص قطن", 5, 2, "unknown"],
  ]);

  // 3. One pair of jeans is sold after it was counted.
  await done(204, ask("PUT", `${at}/lines/${jeans.id}/reason`, { reason: "damaged" }));
  await done(422, ask("PUT", `${at}/lines/${jeans.id}/reason`, { reason: "stolen" }));
  await prisma.productVariant.update({
    where: { id: jeans.id },
    data: { stockQuantity: { decrement: 1 } },
  });
  assert.deepEqual([await stock(jeans), await stock(cotton)], [5, 5], "nothing before he agrees");
  const ended = (await done(200, ask("POST", `${at}/finish`))).count;
  assert.deepEqual([ended.status, ended.different, ended.left], ["done", 2, 1]);
  assert.equal(await stock(jeans), 3, "two missing, and the one sold since");
  assert.deepEqual([await stock(linen), await stock(belt)], [9, 4], "matched, and not counted");
  // 4.
  assert.equal(await stock(cotton), 5, "four are promised: two on the shelf is not written");
  const last = (await done(200, ask("GET", `${at}/differences`))).differences;
  assert.deepEqual(last.map((one) => [one.name, one.corrected]).sort(), [
    ["بنطلون جينز", true],
    ["قميص قطن", false],
  ]);
  const moved = await prisma.inventoryMovement.findMany({
    where: { storeId: a.id, reason: { startsWith: "stock_count" } },
  });
  assert.deepEqual(
    moved.map((row) => [row.variantId, row.delta, row.reason, row.actorKind]),
    [[jeans.id, -2, "stock_count_damaged", "merchant"]]
  );

  // 5.
  assert.equal((await done(409, write(jeans, 1))).error.code, "COUNT_ALREADY_ENDED");
  await done(409, ask("POST", `${at}/finish`));
  await done(409, ask("DELETE", at));
  const file = await fetch(`${base}/merchant/stores/${a.slug}${at}/report.xlsx`, {
    headers: { authorization: `Bearer ${a.token}` },
  });
  const rows = (await readXlsx(Buffer.from(await file.arrayBuffer()), 100)).map((row) => row.cells);
  assert.equal(rows.length, 4, "a heading and the three counted");
  assert.deepEqual(rows.find((row) => row[0] === "بنطلون جينز").slice(3), [
    ...["6", "4", "-2", "تالف", "نعم"],
  ]);
  const second = (await done(201, start(null))).count;
  assert.deepEqual([second.categoryName, second.lines], [null, 5]);
  const path = `/inventory/counts/${second.id}`;
  await done(200, ask("PUT", `${path}/lines/${belt.id}`, { counted: 1 }));
  const typed = { stockQuantity: 2, reason: "stock_table" };
  const url = `/catalog/products/${belt.product.id}/variants/${belt.id}/inventory`;
  await done(200, ask("POST", url, typed));
  assert.equal(
    (await done(200, ask("GET", "/inventory/count"))).count.counted,
    0,
    "the number was typed by hand since: count it again"
  );
  await done(200, ask("PUT", `${path}/lines/${belt.id}`, { counted: 0 }));
  await done(204, ask("DELETE", path));
  assert.equal(await stock(belt), 2, "a cancelled count changes nothing");
  assert.equal((await done(200, ask("GET", "/inventory/count"))).count, null);

  // 6.
  await done(403, ask("GET", "/inventory/count", undefined, b.token));
  await done(404, request(`/merchant/stores/${b.slug}${at}/lines`, { token: b.token }));
  await done(
    404,
    request(`/merchant/stores/${b.slug}${at}/finish`, { method: "POST", token: b.token })
  );
  const who = { slug: a.slug, token: a.token, testId, tag: "keeper", roleCode: "store_staff" };
  const keeper = await hireInRole(request, base, who);
  const his = (
    await done(201, ask("POST", "/inventory/counts", { categoryId: scents }, keeper.token))
  ).count;
  await done(204, ask("DELETE", `/inventory/counts/${his.id}`, undefined, keeper.token));
  const overrides = [{ permissionCode: "inventory.update", effect: "deny" }];
  await done(200, ask("PUT", `/team/${keeper.id}/overrides`, { overrides }));
  await done(403, ask("GET", "/inventory/count", undefined, keeper.token));
  console.log(JSON.stringify({ suite: "stock-count", ok: true }));
} finally {
  server.close();
  await prisma.$disconnect();
}
