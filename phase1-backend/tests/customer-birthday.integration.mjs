/**
 * Decision ق-316 (ideas study ت-6) — an optional birthday the customer gives, that the merchant
 * sees and acts on himself. No coupon is sent for it (ق-60 still covers occasion coupons).
 *
 *   a new customer has none; he sets a past date and reads it back; a date in the future, or one
 *   no person could be born on, is refused (422); the store's customer directory shows it; he can
 *   clear it again; and nothing is written to the outbox for it.
 *
 * Run: pnpm customer-birthday:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { storefrontBuyer } from "./helpers/storefront-buyer.mjs";

const testId = `bday-${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "customer-birthday-test-secret-only-not-for-production"
);

try {
  const {
    slug,
    token,
    id: storeId,
  } = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "BirthdayPass!2026",
  });
  const buyer = storefrontBuyer({ request, prisma, base, slug, testId, password: "Shopper!2026x" });
  const who = await buyer.shopper(1);
  const url = `/store/${slug}/account/birthday`;
  const put = (birthDate) => request(url, { method: "PUT", token: who.token, body: { birthDate } });

  const none = await request(url, { token: who.token });
  assert.equal(none.status, 200, JSON.stringify(none.payload));
  assert.equal(none.payload.birthDate, null, "nothing until he gives it");

  const saved = await put("1994-03-12");
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  assert.equal(saved.payload.birthDate, "1994-03-12");
  assert.equal((await request(url, { token: who.token })).payload.birthDate, "1994-03-12");

  const nextYear = `${new Date().getUTCFullYear() + 1}-01-01`;
  for (const wrong of [nextYear, "1890-05-05", "1994-02-30", "12/03/1994"]) {
    const refused = await put(wrong);
    assert.equal(refused.status, 422, `${wrong}: ${JSON.stringify(refused.payload)}`);
  }
  assert.equal((await request(url)).status, 401, "his own, behind his session");

  const directory = await request(`/merchant/stores/${slug}/customers`, { token });
  assert.equal(directory.status, 200, JSON.stringify(directory.payload));
  const row = directory.payload.customers.find((customer) => customer.fullName === "زبون 1");
  assert.equal(row?.birthDate, "1994-03-12", "the merchant sees it");

  const cleared = await put(null);
  assert.equal(cleared.status, 200, JSON.stringify(cleared.payload));
  assert.equal(cleared.payload.birthDate, null, "and he can take it back");

  const mail = await prisma.notificationOutbox.count({
    where: { storeId, eventType: { contains: "birthday" } },
  });
  assert.equal(mail, 0, "no coupon and no message is sent for it");

  console.log(JSON.stringify({ suite: "customer-birthday", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
