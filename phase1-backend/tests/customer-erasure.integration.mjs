/**
 * ق-420 — «حذف حسابي»: who a customer was goes, what they bought stays.
 *
 * Two people used everything they could (`helpers/lived-in-account.mjs`): a market shopper, and a
 * customer of one store with the SAME phone.
 *
 *   1. REFUSALS: no password, a wrong one, and an order still on its way.
 *   2. THE SHOPPER deletes the account: not one column of text or JSON in the database holds the
 *      name, the address, the email or a word written about them; the pictures leave storage.
 *      The store customer with the same phone is another account and is not touched.
 *   3. THE CUSTOMER deletes theirs while storage is down: the account goes at once, the pictures
 *      when storage answers again. Now the phone is nowhere either.
 *   4. TOTALS: every figure either merchant reads about sales is the same before and after, and
 *      the screens that showed these people open and do not name them.
 *   5. AN OLDER COPY of the database brings both back; the worker deletes them again.
 *   6. AN ORDER AND A DELETION at the same moment: one of the two happens. An order for a deleted
 *      account is refused by the database, and the phone may open a new account.
 *
 * Run: pnpm customer-erasure:test
 */
import assert from "node:assert/strict";
import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { messagingWorld } from "./helpers/messaging-world.mjs";
import { tracesOf } from "./helpers/personal-trace.mjs";
import { deliver, livedInCustomer, livedInShopper, newTag } from "./helpers/lived-in-account.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
// Mail is set up and nothing sends it: what would go to these two waits in the outbox.
process.env.CODIQ_SMTP_HOST = "smtp.invalid.test";
process.env.CODIQ_SMTP_FROM = "codiq@example.test";
process.env.CODIQ_PUBLIC_BASE_URL = "https://erase.example.test";
process.env.CODIQ_ENCRYPTION_KEY ??= "erase-test-root-not-a-secret-0123456789abcdef";
const testId = `erase${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const bucket = await startMotoBucket(4611, `codiq-${testId}`);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { erasureJob } = await import("../src/modules/customer-erasure/job.ts");

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
const phone = `+96476${digits}3`;
const shopperTag = newTag();
const customerTag = newTag();
/** What every way of writing the number shares — and the second number beside it, one digit away. */
const national = phone.slice(4, -1);

async function storedKeys() {
  const listed = await bucket.s3.send(new ListObjectsV2Command({ Bucket: bucket.bucket }));
  return (listed.Contents ?? []).map((object) => object.Key).sort();
}

/** Fields that say when a report was read, not what was sold. */
const CLOCK = new Set(["generatedAt", "from", "to"]);

/** Everything a merchant reads about what was sold. */
async function salesOf(merchant) {
  const at = `/merchant/stores/${merchant.store.slug}`;
  const read = async (path) => {
    const { status, payload } = await merchant.api.request(path);
    assert.equal(status, 200, `${path}: ${JSON.stringify(payload)}`);
    return JSON.parse(JSON.stringify(payload, (key, value) => (CLOCK.has(key) ? null : value)));
  };
  const analytics = ["summary", "sales-series", "top-products", "status-funnel", "coupons"];
  return {
    analytics: await Promise.all(analytics.map((n) => read(`${at}/marketing/analytics/${n}`))),
    counts: await read(`${at}/order-status-counts`),
    report: await read("/merchant/finance/report"),
    cash: await read(`${at}/orders/cod-reconciliation`),
    orders: await prisma.$queryRaw`
      SELECT order_number, status::text, total_iqd, subtotal_iqd, delivery_fee_iqd
        FROM store_orders WHERE store_id = ${merchant.store.id}::uuid ORDER BY order_number`,
    ledger: await prisma.$queryRaw`
      SELECT entry_type, subtotal_iqd, delivery_fee_iqd, commission_iqd
        FROM ledger_entries WHERE store_id = ${merchant.store.id}::uuid ORDER BY created_at, id`,
  };
}

/** The screens that named them: they open, and say nothing about who it was. */
async function screensAreQuiet(merchant, orderId, words) {
  const at = `/merchant/stores/${merchant.store.slug}`;
  const order = `${at}/orders/${orderId}`;
  const paths = [
    ...["orders", "customers", "returns", "reviews", "messages", "support-tickets"],
    ...["audit-events", "notifications/log", "orders/export.csv", "inventory/returns"],
    ...["marketing/abandoned-carts", "marketing/analytics/customers", "dashboard", "attention"],
  ].map((path) => `${at}/${path}`);
  const ofOrder = ["", "/history", "/notes", "/whatsapp", "/tags"].map((path) => order + path);
  const sheet = `${at}/orders/print/sheet?ids=${orderId}`;
  for (const path of [...paths, ...ofOrder, sheet]) {
    await clearLimits();
    const { status, payload } = await merchant.api.request(path);
    const text = typeof payload === "string" ? payload : JSON.stringify(payload);
    assert.equal(status, 200, `${path}: ${text.slice(0, 300)}`);
    for (const word of words) assert.ok(!text.includes(word), `${path} still names them`);
  }
}

const refusal = async (answer) => {
  const { status, payload } = await answer;
  return [status, payload.error?.code];
};

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { A, B } = world;
  const given = { prisma, world, phone, clearLimits };
  const shopper = await livedInShopper({ ...given, tag: shopperTag });
  const customer = await livedInCustomer({ ...given, tag: customerTag });
  const eraseShopper = (password) =>
    shopper.api.request("/market/me/erase", { method: "POST", body: { password } });

  // ── 1. refusals ──────────────────────────────────────────────────────────
  assert.deepEqual(await refusal(eraseShopper()), [422, "PASSWORD_REQUIRED"]);
  assert.deepEqual(await refusal(eraseShopper("NotMine!2026")), [422, "INVALID_PASSWORD"]);
  assert.deepEqual(
    await refusal(eraseShopper(shopper.password)),
    [409, "ACCOUNT_HAS_OPEN_RETURN"],
    "a return the store has not answered still needs to know whose it is"
  );
  await shopper.send(`/market/orders/${shopper.order.id}/return`, "DELETE");
  const second = await shopper.buy("second");
  for (const status of ["out_for_delivery", "preparation", "processing", "new"]) {
    await prisma.storeOrder.update({ where: { id: second.id }, data: { status } });
    await clearLimits();
    const open = await refusal(eraseShopper(shopper.password));
    assert.deepEqual(open, [409, "ACCOUNT_HAS_OPEN_ORDER"], `an order in «${status}» is open`);
  }
  await deliver(prisma, A, second.id, shopperTag);

  // ── 2. the shopper ───────────────────────────────────────────────────────
  const secondPhone = shopperTag; // ق-526: the other number he left
  const shippingAddressLine1 = shopperTag; // a street, from before ق-565
  const data = { secondPhone, shippingAddressLine1 };
  await prisma.storeOrder.update({ where: { id: second.id }, data });
  const lived = await tracesOf(prisma, [shopperTag]);
  const mustHold = [
    ...["shoppers.full_name", "shoppers.email", "shopper_addresses.address_line"],
    ...["customers.full_name", "store_orders.customer_name"],
    ...["store_orders.customer_note", "store_orders.shipping_address_line1", "order_notes.body"],
    ...["store_orders.second_phone", "store_orders.shipping_landmark"],
    ...["order_status_events.note", "order_whatsapp_sends.message_body", "order_ratings.note"],
    ...["return_requests.reason", "support_tickets.description", "conversation_messages.body"],
    ...[
      "market_contact_messages.body",
      "market_app_feedback.note",
      "email_change_requests.new_email",
    ],
    ...["notification_outbox.recipient", "password_reset_tokens.email_normalized"],
    ...["shopper_partner_links.partner_account_id", "push_subscriptions.endpoint"],
  ];
  const absent = mustHold.filter((place) => !lived.includes(place));
  assert.deepEqual(absent, [], "the shopper lived in all of these before");
  const before = { A: await salesOf(A), B: await salesOf(B) };
  const keys = await storedKeys();
  assert.equal(keys.length, 4, `an avatar, a ticket's, a prescription, a review's: ${keys}`);
  const neighbour = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
  const rowOfShopper = await prisma.shopper.findUniqueOrThrow({ where: { id: shopper.id } });
  const rowInA = await prisma.customer.findFirstOrThrow({ where: { shopperId: shopper.id } });

  const erased = await eraseShopper(shopper.password);
  assert.deepEqual([erased.status, erased.payload], [200, { erased: true }]);
  const me = await shopper.api.request("/market/me");
  assert.equal(me.payload.shopper, null, "the session went with the account");
  assert.deepEqual(await tracesOf(prisma, [shopperTag]), [], "no word of theirs is left anywhere");
  assert.deepEqual(await tracesOf(prisma, [national], { storeId: A.store.id }), []);
  assert.deepEqual(
    await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } }),
    neighbour,
    "the same phone in another store is another account"
  );
  assert.equal(await prisma.customerIdentity.count({ where: { phoneNormalized: phone } }), 1);
  const noteOf = (kind, id) => `erasures/${kind}/${id}`;
  const afterShopper = await storedKeys();
  assert.ok(afterShopper.includes(noteOf("shopper", shopper.id)), "the note outside the database");
  assert.equal(afterShopper.length, 3, "his two pictures are gone, the customer's two are not");

  // ── 3. the customer, while storage is down ───────────────────────────────
  const traces = await tracesOf(prisma, [customerTag]);
  assert.ok(traces.includes("order_tags.tag"), "a tag on his order may carry his name");
  assert.ok(!traces.includes("store_audit_events.entity_label"), "ق-433: the log never holds it");
  const eraseCustomer = (password) => {
    const at = `/account/erase`;
    return customer.send(at, "POST", { password });
  };
  await assert.rejects(eraseCustomer(undefined), /PASSWORD_REQUIRED/);
  process.env.PRODUCT_S3_BUCKET = "nowhere";
  assert.deepEqual(await eraseCustomer(customer.password), { erased: true });
  assert.deepEqual(await tracesOf(prisma, [shopperTag, customerTag, national]), []);
  assert.equal(await prisma.customerErasure.count({ where: { completedAt: null } }), 1, "owed");
  process.env.PRODUCT_S3_BUCKET = bucket.bucket;
  assert.deepEqual(await erasureJob(), { settled: 1, erasedAgain: 0 });
  assert.deepEqual(
    await storedKeys(),
    [noteOf("customer", customer.id), noteOf("shopper", shopper.id)],
    "only the two notes are left in storage"
  );

  // ── 4. totals and screens ────────────────────────────────────────────────
  assert.deepEqual(await salesOf(A), before.A, "store A sold what it sold");
  assert.deepEqual(await salesOf(B), before.B, "store B sold what it sold");
  const words = [shopperTag, customerTag, national];
  await screensAreQuiet(A, shopper.order.id, words);
  await screensAreQuiet(B, customer.order.id, words);
  const owner = await world.platformOwner();
  for (const path of [
    "/platform/customers",
    `/platform/market/support-tickets/${shopper.ticketId}`,
  ]) {
    const { status, payload } = await owner.request(path);
    assert.equal(status, 200, `${path}: ${JSON.stringify(payload)}`);
    for (const word of words) assert.ok(!JSON.stringify(payload).includes(word), path);
  }

  // ── 5. an older copy of the database ─────────────────────────────────────
  // The columns the database writes itself (the search ones) are not given back by hand.
  const asItWas = ({ id, searchFullName: _name, searchEmail: _email, ...row }) => ({
    where: { id },
    data: { ...row, erasedAt: null },
  });
  await prisma.shopper.update(asItWas(rowOfShopper));
  await prisma.customer.update(asItWas(rowInA));
  await prisma.customer.update(asItWas(neighbour));
  assert.ok((await tracesOf(prisma, [shopperTag])).length > 0, "they are back");
  assert.deepEqual(await erasureJob(), { settled: 0, erasedAgain: 2 });
  assert.deepEqual(await tracesOf(prisma, [shopperTag, customerTag, national]), []);
  assert.deepEqual(await erasureJob(), { settled: 0, erasedAgain: 0 }, "and once is enough");

  // ── 6. what was on its way in ────────────────────────────────────────────
  const { stranger, buy } = world;
  await clearLimits();
  const [order, gone] = await Promise.all([
    buy(stranger, A).then(
      () => "placed",
      (refused) => refused.message
    ),
    stranger.api.request("/market/me/erase", {
      method: "POST",
      body: { password: shopper.password },
    }),
  ]);
  const deleted = gone.status === 200;
  assert.ok(deleted || gone.payload.error.code === "ACCOUNT_HAS_OPEN_ORDER", `${gone.status}`);
  assert.equal(order === "placed", !deleted, `one of the two, never both: ${order}`);
  assert.ok(!/ 5\d\d /.test(order), order);
  await assert.rejects(
    prisma.storeOrder.create({
      data: {
        storeId: B.store.id,
        customerId: customer.id,
        orderNumber: `${testId}-late`,
        customerName: customerTag,
        status: "new",
        subtotalIqd: 1000,
        totalIqd: 1000,
      },
    }),
    /CODIQ_ACCOUNT_ERASED/
  );
  await clearLimits();
  const anew = await world.client().request("/market/auth/register", {
    method: "POST",
    body: {
      phone,
      fullName: "حساب جديد",
      email: `again-${testId}@codiq.test`,
      password: "Another!2026Strong",
    },
  });
  assert.equal(anew.status, 201, JSON.stringify(anew.payload));
  assert.notEqual(anew.payload.shopper.id, shopper.id);
  console.log(
    JSON.stringify({ phase: "customer-erasure", status: "passed", places: lived.length })
  );
} finally {
  await world?.unlist();
  server.close();
  await bucket.stop();
  await prisma.$disconnect();
}
