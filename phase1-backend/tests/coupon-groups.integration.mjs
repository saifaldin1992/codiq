/**
 * Ideas study ت-2 (second half) — a coupon kept for ONE customer group:
 *
 *   the merchant picks a group of HIS store (another store's group, or one that does not exist,
 *   is refused); the coupon names its group in the list; a member gets the discount, a customer
 *   outside the group and an anonymous preview are refused with COUPON_NOT_FOR_YOU — at the
 *   preview AND under the checkout lock; clearing the group opens the coupon to everyone again;
 *   a group a live coupon is kept for cannot be deleted (409); and deleting a group that only a
 *   TRASHED coupon was kept for frees it, but that coupon comes back paused — restoring it never
 *   silently widens it to every customer.
 *
 * Run: pnpm coupon-groups:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `cpgrp-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "coupon-groups-test-secret-only-not-for-production"
);
const { lockCouponForCheckout, previewCoupon } = await import("../src/services/coupon.service.ts");
const phone = (n) => `+9647${n}${String(Date.now()).slice(-8)}`;
const codeOf = (answer) => answer.payload?.error?.code ?? answer.payload?.code;
const refusal = async (promise) => {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  assert.fail("expected a refusal");
};

try {
  const a = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: phone(5),
    password: "CouponGroupsA!2026",
  });
  const b = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: phone(6),
    password: "CouponGroupsB!2026",
  });
  const call = (who, path, method = "GET", body) =>
    request(`/merchant/stores/${who.slug}${path}`, {
      method,
      token: who.token,
      ...(body ? { body } : {}),
    });
  const customer = (fullName) =>
    prisma.customer.create({ data: { storeId: a.id, fullName, isGuest: true } });
  const [member, outsider] = await Promise.all([customer("عضو المجموعة"), customer("زبون آخر")]);

  const vip = (await call(a, "/customer-groups", "POST", { name: "VIP" })).payload.group;
  const foreignGroup = (await call(b, "/customer-groups", "POST", { name: "VIP" })).payload.group;
  await call(a, `/customer-groups/${vip.id}/members`, "PUT", { add: [member.id] });

  const coupons = "/marketing/coupons";
  const base = { kind: "percent", percentOff: 10 };
  for (const customerGroupId of [foreignGroup.id, "00000000-0000-4000-8000-000000000000"]) {
    const refused = await call(a, coupons, "POST", { ...base, code: "NOPE", customerGroupId });
    assert.equal(refused.status, 422, JSON.stringify(refused.payload));
  }
  const created = await call(a, coupons, "POST", {
    ...base,
    code: "VIPONLY",
    customerGroupId: vip.id,
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  assert.deepEqual(created.payload.coupon.customerGroup, { id: vip.id, name: "VIP" });
  const listed = await call(a, coupons);
  assert.deepEqual(listed.payload.coupons[0].customerGroup, { id: vip.id, name: "VIP" });
  const couponId = created.payload.coupon.id;

  const preview = (customerId) => previewCoupon(a.id, customerId, "VIPONLY", 50_000);
  assert.equal((await preview(member.id)).discountIqd, 5_000, "a member gets the discount");
  for (const who of [outsider.id, undefined]) {
    const error = await refusal(preview(who));
    assert.equal(error.code, "COUPON_NOT_FOR_YOU", `preview for ${who ?? "anonymous"}`);
    assert.equal(error.status, 422);
  }
  const lock = (customerId) =>
    prisma.$transaction((tx) => lockCouponForCheckout(tx, a.id, customerId, "VIPONLY"));
  assert.equal((await lock(member.id)).id, couponId, "the checkout lock lets a member through");
  assert.equal((await refusal(lock(outsider.id))).code, "COUPON_NOT_FOR_YOU");

  const opened = await call(a, `${coupons}/${couponId}`, "PATCH", { customerGroupId: null });
  assert.equal(opened.status, 200, JSON.stringify(opened.payload));
  assert.equal(opened.payload.coupon.customerGroup, null);
  assert.equal((await preview(outsider.id)).discountIqd, 5_000, "open to everyone again");
  const foreignPatch = await call(a, `${coupons}/${couponId}`, "PATCH", {
    customerGroupId: foreignGroup.id,
  });
  assert.equal(foreignPatch.status, 422, JSON.stringify(foreignPatch.payload));
  await call(a, `${coupons}/${couponId}`, "PATCH", { customerGroupId: vip.id });

  const inUse = await call(a, `/customer-groups/${vip.id}`, "DELETE");
  assert.equal(inUse.status, 409, JSON.stringify(inUse.payload));
  assert.equal(codeOf(inUse), "CUSTOMER_GROUP_IN_USE");

  assert.equal((await call(a, `${coupons}/${couponId}`, "DELETE")).status, 200);
  const freed = await call(a, `/customer-groups/${vip.id}`, "DELETE");
  assert.equal(freed.status, 204, JSON.stringify(freed.payload));
  const trashed = await prisma.coupon.findUnique({ where: { id: couponId } });
  assert.equal(trashed.customerGroupId, null);
  const restored = await call(a, `${coupons}/${couponId}/restore`, "POST", {});
  assert.equal(restored.status, 200, JSON.stringify(restored.payload));
  const back = await prisma.coupon.findUnique({ where: { id: couponId } });
  assert.equal(back.isActive, false, "a coupon whose group is gone comes back paused");

  console.log(JSON.stringify({ suite: "coupon-groups", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
