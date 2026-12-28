/**
 * ق-530 — a product's sizes and colours in one press.
 *
 *   1. 4 sizes × 3 colours are 12 options, each with its own code, stock and movement; the plain
 *      option nobody ordered becomes the first of them, so nothing is left over.
 *   2. The same list sent again changes no stock and makes nothing.
 *   3. A combination left out is deleted; one a past order names is hidden and its order still
 *      reads it, and put back in the list it is the same option again.
 *   4. The default option is always one that is shown.
 *   5. An option written by hand with other words is not touched.
 *   6. Twice the same combination, none shown, no size and no colour, another store's product:
 *      each refused, and nothing is saved.
 *   7. Staff who may change products but not delete them hide a combination, never delete it.
 *   8. The price after a discount, written on the product, is what every size is sold at to the
 *      dinar, with the price before it crossed out; one size with a price of its own keeps it, and
 *      a renamed product does not rename its sizes. A price not under the one before is refused.
 *   9. ق-555: the first size, which is also the default, is named like the others: in a bundle, in a
 *      cart line that is refused, and in the stock forecast. A product of one kind has no name to
 *      add.
 *  10. ق-555: a price the merchant did not write in this list is not sent back over a newer one.
 *
 * Run: pnpm product-options:test
 */
import assert from "node:assert/strict";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { setProductOptions } from "../src/modules/product-options/service.ts";

const testId = `options-${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "product-options-test-secret-only-not-for-production"
);
const { signUp, guestOrder } = firstDayStores({ prisma, base, request, testId });
const SIZES = ["S", "M", "L", "XL"];
const COLOURS = [
  ["أسود", "#16181F"],
  ["أبيض", "#ffffff"],
  ["كحلي", "#1d2f63"],
];
const all = SIZES.flatMap((size) =>
  COLOURS.map(([colour, swatch]) => ({
    size,
    colour,
    swatch,
    priceIqd: 25000,
    stockQuantity: 5,
    isActive: true,
  }))
);
const nameOf = (row) => [row.size, row.colour].filter(Boolean).join("، ");

try {
  const a = await signUp("a", 1);
  const b = await signUp("b", 2);
  const send = (store, method, path, body) =>
    request(`/merchant/stores/${store.slug}/catalog/products${path}`, {
      method,
      token: store.token,
      body,
    });
  const add = async (name) => {
    const made = await send(a, "POST", "", { name, priceIqd: 25000, isActive: true });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    return made.payload.product;
  };
  const put = (id, combinations, who = a) => send(who, "PUT", `/${id}/options`, { combinations });
  const ok = async (id, combinations) => {
    const answer = await put(id, combinations);
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload;
  };
  const movements = (productId) => prisma.inventoryMovement.count({ where: { productId } });

  // 1.
  const shirt = await add("قميص كتان");
  const { variants, hidden, removed } = await ok(shirt.id, all);
  assert.deepEqual([variants.length, hidden, removed], [12, 0, 0]);
  assert.deepEqual(
    variants.map((row) => row.name),
    all.map(nameOf)
  );
  assert.equal(new Set(variants.map((row) => row.sku)).size, 12, "each its own code");
  assert.ok(
    variants.every((row) => row.sku.startsWith(shirt.sku)),
    "codes follow the product's"
  );
  assert.deepEqual(variants[0].options, { القياس: "S", اللون: "أسود" });
  assert.equal(variants[0].swatch, "#16181f");
  assert.ok(variants[0].isDefault && variants.filter((row) => row.isDefault).length === 1);
  assert.ok(variants.every((row) => row.stockQuantity === 5));
  assert.equal(await movements(shirt.id), 12, "each arrival is in the stock movements");
  const page = await request(`/store/${a.slug}/products/${shirt.id}`);
  assert.equal(page.payload.product.variants.length, 12, "the shop offers all twelve");

  // 2.
  const again = await ok(
    shirt.id,
    all.map((row) => ({ ...row, stockQuantity: 99 }))
  );
  assert.deepEqual(
    again.variants.map((row) => [row.id, row.stockQuantity]),
    variants.map((row) => [row.id, 5])
  );
  assert.equal(await movements(shirt.id), 12);

  // 3 + 4: the first one, which is the default, is ordered; it and the last leave the list.
  const sold = variants[0];
  const order = await guestOrder(a, shirt.id, "بغداد", 1);
  assert.equal(order.status, 201, JSON.stringify(order.payload));
  const short = await ok(shirt.id, all.slice(1, 11));
  assert.deepEqual([short.hidden, short.removed], [1, 1]);
  const kept = short.variants.find((row) => row.id === sold.id);
  assert.equal(kept.isActive, false, "named by a past order: hidden, not deleted");
  assert.equal(kept.isDefault, false);
  assert.equal(short.variants.find((row) => row.isDefault).name, nameOf(all[1]));
  const line = await prisma.orderItem.findFirstOrThrow({ where: { variantId: sold.id } });
  assert.equal(line.quantity, 1, "the past order still reads it");
  const back = await ok(shirt.id, all);
  assert.equal(back.variants[0].id, sold.id, "back in the list, the same option");
  assert.equal(back.variants[0].isActive, true);
  assert.equal(back.variants.length, 12);

  // 5.
  const byHand = await send(a, "POST", `/${shirt.id}/variants`, {
    name: "هدية مغلفة",
    priceIqd: 30000,
    options: { التغليف: "هدية" },
  });
  assert.equal(byHand.status, 201);
  const withHand = await ok(shirt.id, all);
  assert.ok(withHand.variants.some((row) => row.name === "هدية مغلفة" && row.isActive));

  // 6.
  const refuse = async (answer, status, code) => {
    assert.equal(answer.status, status, JSON.stringify(answer.payload));
    if (code) assert.equal(answer.payload.error.code, code);
  };
  await refuse(await put(shirt.id, [all[0], all[0]]), 422, "DUPLICATE_COMBINATION");
  await refuse(await put(shirt.id, [{ ...all[0], isActive: false }]), 422, "NO_COMBINATION_SHOWN");
  assert.ok([400, 422].includes((await put(shirt.id, [{ priceIqd: 1 }])).status));
  await refuse(await put(shirt.id, all, b), 404, "RESOURCE_NOT_FOUND");
  assert.equal(await prisma.productVariant.count({ where: { productId: shirt.id } }), 13);

  // 7.
  const scarf = await add("وشاح");
  await setProductOptions(a.id, scarf.id, all.slice(0, 2), false);
  const less = await setProductOptions(a.id, scarf.id, all.slice(0, 1), false);
  assert.deepEqual([less.hidden, less.removed], [1, 0]);

  // 8.
  const edit = (body) => send(a, "PATCH", `/${shirt.id}`, body);
  await ok(
    shirt.id,
    all.map((row, index) => (index === 5 ? { ...row, priceIqd: 27000 } : row))
  );
  const cut = await edit({ name: "قميص صيفي", priceIqd: 20750, compareAtPriceIqd: 25000 });
  assert.equal(cut.status, 200, JSON.stringify(cut.payload));
  const offered = (await request(`/store/${a.slug}/products/${shirt.id}`)).payload.product;
  assert.equal(offered.compareAtPriceIqd, 25000);
  const priceOf = Object.fromEntries(offered.variants.map((row) => [row.name, row.priceIqd]));
  assert.equal(priceOf[nameOf(all[5])], 27000);
  assert.ok(all.every((row, index) => index === 5 || priceOf[nameOf(row)] === 20750));
  const raised = await edit({ priceIqd: 30000, compareAtPriceIqd: null });
  assert.equal(raised.status, 200, "both prices move in one save");
  await refuse(await edit({ priceIqd: 9000, compareAtPriceIqd: 9000 }), 422);
  const made = await send(a, "POST", "", {
    name: "حزام",
    priceIqd: 11111,
    compareAtPriceIqd: 13000,
    isActive: true,
  });
  assert.deepEqual(
    [made.payload.product.priceIqd, made.payload.product.compareAtPriceIqd],
    [11111, 13000]
  );

  // 9.
  const dress = await add("فستان");
  const sizes = (await ok(dress.id, all.slice(0, 2))).variants;
  const [firstName, secondName] = sizes.map((row) => row.name);
  assert.ok(sizes[0].isDefault);
  const pair = await request(`/merchant/stores/${a.slug}/bundles`, {
    method: "POST",
    token: a.token,
    body: {
      ...{ name: "فستان وحزام", priceIqd: 30000 },
      items: [
        { variantId: sizes[0].id, quantity: 1 },
        { variantId: made.payload.product.variants[0].id, quantity: 1 },
      ],
    },
  });
  assert.equal(pair.status, 201, JSON.stringify(pair.payload));
  assert.deepEqual(
    pair.payload.bundle.items.map((item) => item.variantName),
    [firstName, null]
  );
  const { refusedLine } = await import("../src/services/storefront/refused-line.ts");
  const refusedName = (name, productName) =>
    refusedLine(
      { id: "1", variantId: "1", quantity: 1 },
      { name, productName, isDefault: true },
      "",
      0
    ).variantName;
  assert.equal(refusedName(firstName, "فستان"), firstName);
  assert.equal(refusedName("فستان", "فستان"), null);
  const { stockForecasts, stockForecastFor } =
    await import("../src/services/stock-forecast.service.ts");
  const buyer = await prisma.storeOrder.findFirstOrThrow({ where: { storeId: a.id } });
  await prisma.orderItem.createMany({
    data: sizes.map((row) => ({
      ...{ orderId: buyer.id, productId: dress.id, variantId: row.id, sku: row.sku },
      ...{ productName: "فستان", variantName: row.name, quantity: 9 },
      ...{ unitPriceIqd: 25000, lineTotalIqd: 225000 },
    })),
  });
  const told = (await stockForecasts(a.id)).filter((row) => row.productId === dress.id);
  const inFull = [`فستان — ${firstName}`, `فستان — ${secondName}`];
  assert.deepEqual(told.map((row) => row.name).sort(), [...inFull].sort());
  assert.equal((await stockForecastFor(a.id, sizes[0].id)).name, inFull[0]);

  // 10.
  const dearer = await send(a, "PATCH", `/${dress.id}`, { priceIqd: 40000 });
  assert.equal(dearer.status, 200, JSON.stringify(dearer.payload));
  const resent = await ok(dress.id, [
    { ...all[0], keepPrice: true },
    { ...all[1], priceIqd: 26000 },
    { ...all[2], keepPrice: true },
  ]);
  assert.deepEqual(
    resent.variants.map((row) => row.priceIqd),
    [40000, 26000, 25000],
    "the newer price, the one he wrote, and the first price of a new one"
  );

  // Two presses at the same moment are one product with one of each.
  const twin = await add("بنطلون");
  await Promise.all([ok(twin.id, all), ok(twin.id, all)]);
  assert.equal(await prisma.productVariant.count({ where: { productId: twin.id } }), 12);
  console.log(JSON.stringify({ suite: "product-options", ok: true }));
} finally {
  server.close();
  await prisma.$disconnect();
}
