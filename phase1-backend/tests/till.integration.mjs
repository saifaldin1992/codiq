/**
 * The till beside the sale itself, over HTTP and against the database:
 *
 *   ق-520  a scanned code is answered by its product, an option's own code too, in this store alone.
 *   ق-521  the number the till printed is the sale's number; one already used gets a tail, never a
 *          second sale of the same number. The receipt's settings are the merchant's to change.
 *   ق-522  pieces of a receipt come back: the customer gets what he paid for them, a sound piece
 *          returns to the shelf and a damaged one does not, and no piece comes back twice.
 *
 * Run: pnpm till:test
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { jsonRequest } from "./helpers/json-request.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { testDatabase } from "./helpers/web-server.mjs";

process.env.SESSION_JWT_SECRET ??= "till-integration-secret-not-for-production";
const { prisma } = await testDatabase();
const { createApp } = await import("../src/http/app.ts");
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const request = jsonRequest(`http://127.0.0.1:${server.address().port}`, {
  clear: () => prisma.$executeRaw`DELETE FROM storefront_rate_limits`,
  origin: "writes",
  body: "truthy",
});
const runId = `till-${Date.now().toString(36)}`;

/** A merchant with a store, signed in. */
async function shop(tag) {
  const email = `${runId}.${tag}@codiq.test`;
  const password = "TillMerchant2026!";
  const phone = `+9647${String(Date.now() + tag.charCodeAt(0)).slice(-9)}`;
  const who = { ownerName: "صاحب المتجر", businessName: `متجر ${tag}`, phone, email, password };
  const made = await registerMerchantDirect(who);
  assert.equal(made.status, 201, JSON.stringify(made.payload));
  const slug = `${runId}-${tag}`;
  const store = await prisma.store.create({
    data: { merchantId: made.payload.account.id, name: slug, slug, defaultSubdomain: slug },
  });
  const body = { identifier: email, password };
  const login = await request("/auth/merchant/login", { method: "POST", body });
  const token = login.payload.accessToken;
  const call = (method, path, sent) =>
    request(`/merchant/stores/${slug}/pos${path}`, { method, token, body: sent });
  return { store, token, slug, get: (path) => call("GET", path), call };
}

/** A product whose one option has `stock` pieces. */
async function goods(storeId, sku, priceIqd, stock, more = {}) {
  const data = { storeId, sku, name: `منتج ${sku}`, priceIqd, isActive: true, ...more };
  const product = await prisma.product.create({ data });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });
  await prisma.productVariant.update({
    where: { id: variant.id },
    data: { stockQuantity: stock },
  });
  return { product, variant };
}

/** An ordinary employee of the store, signed in. */
async function cashier(of, tag) {
  const email = `${runId}.${tag}@codiq.test`;
  const temporaryPassword = "till-cashier-2026";
  const hired = await request(`/merchant/stores/${of.slug}/team`, {
    ...{ method: "POST", token: of.token },
    body: { email, displayName: "زينب", temporaryPassword, roleCode: "store_staff" },
  });
  assert.equal(hired.status, 201, JSON.stringify(hired.payload));
  await prisma.staff.updateMany({ where: { email }, data: { passwordSetByProvisionerAt: null } });
  const login = await request(`/auth/staff/stores/${of.slug}/login`, {
    method: "POST",
    body: { email, password: temporaryPassword },
  });
  return { token: login.payload.accessToken, membershipId: hired.payload.membership.id };
}

try {
  const a = await shop("a");
  const b = await shop("b");

  // ── ق-520: a scanned code ─────────────────────────────────────────────────
  const shirt = await goods(a.store.id, "6281000000017", 10_000, 10);
  const large = await prisma.productVariant.create({
    data: {
      ...{ storeId: a.store.id, productId: shirt.product.id, sku: "SHIRT-L", name: "كبير" },
      ...{ priceIqd: 15_000, stockQuantity: 4, isDefault: false, position: 1 },
    },
  });
  await goods(b.store.id, "6289999999999", 9_000, 1);
  const scan = async (code) => {
    const reply = await a.get(`/scan?code=${encodeURIComponent(code)}`);
    assert.equal(reply.status, 200, JSON.stringify(reply.payload));
    return reply.payload.products.flatMap((product) => product.variants.map(({ id }) => id));
  };
  assert.deepEqual(await scan("6281000000017"), [shirt.variant.id]);
  assert.deepEqual(await scan("٦٢٨١٠٠٠٠٠٠٠١٧"), [shirt.variant.id], "in Arabic digits too");
  assert.deepEqual(await scan("shirt-l"), [large.id], "an option's own code finds that option");
  assert.deepEqual(await scan("628100000001"), [], "part of a code is not a code");
  assert.deepEqual(await scan("6289999999999"), [], "another store's product is not here");
  const binned = await request(
    `/merchant/stores/${a.slug}/catalog/products/${shirt.product.id}/variants/${large.id}`,
    {
      method: "DELETE",
      token: a.token,
    }
  );
  assert.ok(binned.status < 300, JSON.stringify(binned.payload));
  assert.deepEqual(await scan("SHIRT-L"), [], "one in the bin is not sold");
  const foreign = await request(`/merchant/stores/${a.slug}/pos/scan?code=1`, { token: b.token });
  assert.ok([403, 404].includes(foreign.status), `another merchant: ${foreign.status}`);

  // ── ق-521: the receipt's number, and its settings ─────────────────────────
  const paired = await a.call("POST", "/devices", { label: "كاشير ١" });
  const { id: deviceId, deviceShort } = paired.payload.device;
  const sell = async (receiptNumber, lines = [[shirt.variant, 1]], more = {}) => {
    const sold = lines.map(([variant, quantity]) => {
      return { variantId: variant.id, quantity, unitPriceIqd: variant.priceIqd };
    });
    const sum = sold.reduce((all, line) => all + line.quantity * line.unitPriceIqd, 0);
    const discountIqd = more.discountIqd ?? 0;
    const body = {
      ...{ deviceId, ticketId: randomUUID(), lines: sold, discountIqd, receiptNumber },
      ...{ totalIqd: sum - discountIqd, deviceReportedAt: new Date().toISOString() },
      ...more,
    };
    const reply = await a.call("POST", "/tickets", body);
    assert.ok([200, 201].includes(reply.status), JSON.stringify(reply.payload));
    return { body, order: reply.payload.order };
  };
  const setup = async () => (await a.get("/setup")).payload;
  assert.equal((await setup()).lastNumbers[deviceId], undefined, "a new device has no number yet");
  const first = await sell(1001);
  assert.equal(first.order.orderNumber, `POS-${deviceShort}-1001`);
  assert.equal((await setup()).lastNumbers[deviceId], 1001);
  const again = await a.call("POST", "/tickets", { ...first.body, receiptNumber: 1005 });
  assert.equal(again.status, 200, "the same sale sent again, under any number, is that sale");
  assert.equal(again.payload.order.orderNumber, `POS-${deviceShort}-1001`);
  const taken = await sell(1001);
  assert.match(taken.order.orderNumber, /^POS-[^-]+-1001-[A-Z0-9]{3}$/);
  const older = await sell(undefined);
  assert.match(older.order.orderNumber, /^POS-[^-]+-[A-Z0-9]{6,}$/);

  await prisma.store.update({
    where: { id: a.store.id },
    data: { addressLine: "الكرادة", city: "بغداد", supportPhone: "+9647705550142" },
  });
  const opened = await setup();
  assert.deepEqual(opened.receipt, { paper: "80", logo: true, auto: false, foot: "" });
  assert.deepEqual(opened.shop, {
    ...{ name: a.slug, address: "الكرادة، بغداد", phone: "+9647705550142", logoUrl: null },
  });
  assert.equal(opened.cashier, "صاحب المتجر");
  const wanted = { paper: "58", logo: false, auto: true, foot: "الإرجاع خلال ٧ أيام" };
  const saved = await a.call("PUT", "/receipt", wanted);
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  assert.deepEqual((await setup()).receipt, wanted);
  for (const wrong of [
    { ...wanted, paper: "70" },
    { ...wanted, foot: "ا".repeat(61) },
  ])
    assert.equal((await a.call("PUT", "/receipt", wrong)).status, 422);

  // ── ق-522: a return at the till ───────────────────────────────────────────
  const plate = await goods(a.store.id, "PLATE", 15_000, 1);
  const cup = await goods(a.store.id, "CUP", 6_000, 10);
  const stockOf = async ({ variant }) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stockQuantity;
  const lines = [
    [cup.variant, 2],
    [plate.variant, 1],
  ];
  const { order: sold } = await sell(1042, lines, { discountIqd: 1000 });
  const open = async (number) => {
    const reply = await a.get(`/returns/sale?number=${encodeURIComponent(number)}`);
    assert.equal(reply.status, 200, JSON.stringify(reply.payload));
    return reply.payload.sales;
  };
  const full = `POS-${deviceShort}-1042`;
  for (const typed of [full, `${deviceShort}-1042`, full.toLowerCase(), "1042", "١٠٤٢"])
    assert.deepEqual(
      (await open(typed)).map((sale) => sale.number),
      [full],
      typed
    );
  assert.deepEqual(await open("9999"), []);
  assert.equal((await open("1001")).length, 2, "a number used twice opens both");
  const [sale] = await open("1042");
  const line = (one, name) => one.lines.find((entry) => entry.name.includes(name));
  const send = (more) =>
    a.call("POST", "/returns", {
      ...{ returnId: randomUUID(), deviceId, orderId: sale.orderId, reason: "changed_mind" },
      ...more,
    });
  const piece = (one, name, quantity, damaged = false) => {
    return { itemId: line(one, name).itemId, quantity, damaged };
  };
  // Paid 26,000 for 27,000 of goods: one cup's share is 5,778, to the nearest note 5,750.
  const wrongMoney = await send({ refundIqd: 6000, lines: [piece(sale, "CUP", 1)] });
  assert.equal(wrongMoney.status, 409, "the amount on the screen is the amount recorded");
  const cupBack = { returnId: randomUUID(), refundIqd: 5750, lines: [piece(sale, "CUP", 1)] };
  const one = await send(cupBack);
  assert.equal(one.status, 201, JSON.stringify(one.payload));
  assert.equal(one.payload.return.refundIqd, 5750);
  assert.equal(await stockOf(cup), 9, "ten, two sold, one back");
  const twice = await send(cupBack);
  assert.equal(twice.status, 200, "the same return sent again is that return");
  assert.equal(await stockOf(cup), 9);
  const over = await send({ refundIqd: 11_500, lines: [piece(sale, "CUP", 2)] });
  assert.equal(over.status, 409, "one cup is left to return, not two");
  const [left] = await open("1042");
  assert.deepEqual([line(left, "CUP").returned, left.refundedIqd, left.closed], [1, 5750, false]);
  const page = await request(
    `/merchant/stores/${a.slug}/catalog/products/${cup.product.id}/insights`,
    { token: a.token }
  );
  const [cups] = page.payload.insights.variants;
  assert.deepEqual([cups.unitsSold, cups.goodsIqd], [1, 6000], "the cup returned was not sold");
  // Two tills at the same moment: one wins.
  const plateBack = { refundIqd: 14_500, lines: [piece(left, "PLATE", 1, true)] };
  const race = await Promise.all([send(plateBack), send(plateBack)]);
  assert.deepEqual(race.map((reply) => reply.status).sort(), [201, 409]);
  assert.equal(await stockOf(plate), 0, "a damaged piece does not go back to the shelf");
  const summary = async () => {
    const reply = await request(`/merchant/stores/${a.slug}/marketing/analytics/summary`, {
      token: a.token,
    });
    assert.equal(reply.status, 200, JSON.stringify(reply.payload));
    return reply.payload.summary.pos.takingsIqd;
  };
  const takings = await summary();
  const last = await send({
    ...{ refundIqd: 26_000 - 5750 - 14_500, reason: "defective" },
    lines: [piece(left, "CUP", 1)],
  });
  assert.equal(last.status, 201, JSON.stringify(last.payload));
  assert.equal(takings - (await summary()), 26_000 - 5750 - 14_500, "each return left the takings");
  const settled = await prisma.storeOrder.findUniqueOrThrow({ where: { id: sale.orderId } });
  assert.equal(settled.status, "returned", "its last piece closes the receipt");
  assert.equal((await open("1042"))[0].closed, true);
  assert.equal(await stockOf(cup), 10);
  const told = await request(`/merchant/stores/${a.slug}/orders/${sold.id}/till-returns`, {
    token: a.token,
  });
  assert.deepEqual(
    told.payload.returns.map((entry) => [entry.reason, entry.refundIqd, entry.by]),
    [
      ["defective", 5750, "صاحب المتجر"],
      ["changed_mind", 14_500, "صاحب المتجر"],
      ["changed_mind", 5750, "صاحب المتجر"],
    ]
  );
  assert.equal(told.payload.returns[1].lines[0].damaged, true);
  const recent = (await a.get("/returns/recent")).payload.sales;
  assert.equal(recent[0].number, full, "the newest sale first");
  assert.deepEqual([recent[0].closed, recent[0].pieces], [true, 3]);

  // What was sold past the shelf never came from it, so it does not go back to it.
  const vase = await goods(a.store.id, "VASE", 9_000, 1);
  await sell(1043, [[vase.variant, 3]]);
  const [beyond] = await open("1043");
  const sendVase = (quantity) =>
    send({
      ...{ orderId: beyond.orderId, refundIqd: 9000 * quantity },
      lines: [piece(beyond, "VASE", quantity)],
    });
  assert.equal((await sendVase(2)).status, 201);
  assert.equal(await stockOf(vase), 1, "the one piece the shelf gave");
  // The rest comes back from the orders page: only what is left, and it is told there too.
  const kept = await prisma.storeOrder.findUniqueOrThrow({ where: { id: beyond.orderId } });
  const moved = await request(`/merchant/stores/${a.slug}/orders/${beyond.orderId}/status`, {
    ...{ method: "POST", token: a.token },
    body: { toStatus: "returned", expectedVersion: kept.version, returnReason: "other" },
  });
  assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  assert.equal(await stockOf(vase), 1);
  const rest = await prisma.posReturn.findFirstOrThrow({
    where: { orderId: beyond.orderId, deviceId: null },
    include: { lines: true },
  });
  assert.deepEqual([rest.refundIqd, rest.lines[0].quantity], [9000, 1]);
  assert.equal((await sendVase(1)).status, 409, "a receipt returned whole takes no more");

  // Its own permission: an employee who sells does not return until the merchant says so.
  const staffToken = await cashier(a, "k");
  const asStaff = (path) =>
    request(`/merchant/stores/${a.slug}/pos${path}`, { token: staffToken.token });
  assert.equal((await asStaff("/setup")).payload.mayReturn, false);
  assert.equal((await asStaff("/returns/recent")).status, 403);
  const allowed = await request(
    `/merchant/stores/${a.slug}/team/${staffToken.membershipId}/overrides`,
    {
      ...{ method: "PUT", token: a.token },
      body: { overrides: [{ permissionCode: "pos.return", effect: "allow" }] },
    }
  );
  assert.equal(allowed.status, 200, JSON.stringify(allowed.payload));
  assert.equal((await asStaff("/setup")).payload.mayReturn, true);
  assert.equal((await asStaff("/returns/recent")).status, 200);
  const elsewhere = await b.get(`/returns/sale?number=${full}`);
  assert.deepEqual(elsewhere.payload.sales, [], "another store's receipt is not here");

  console.log(JSON.stringify({ suite: "till", status: "passed" }));
} finally {
  await prisma.$disconnect();
  server.close();
}
