/** Merchants with one store each, whom the platform's owner moves from plan to plan. */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./merchant-sign-in.mjs";
import { planChange } from "./plan-change.js";

/** What each plan is called now, by its code. */
export async function planNames(prisma) {
  const plans = await prisma.plan.findMany({ select: { code: true, name: true } });
  return Object.fromEntries(plans.map((plan) => [plan.code, plan.name]));
}

/** `merchant()` registers the next one: his store, his token, `moveTo(code)` and `on(path)`. */
export function planMerchants(request, prisma, { testId, owner }) {
  const digits = String(Date.now()).slice(-6);
  let people = 0;
  return async () => {
    people += 1;
    const store = await merchantWithOneStore(request, prisma, {
      ...{ testId, tag: `m${people}`, phone: `+96477${digits}${String(people).padStart(2, "0")}` },
      password: "PlanMerchants!2026",
    });
    const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
    const moveTo = async (planCode) => {
      const body = await planChange(prisma, merchantId, {
        ...{ planCode, paymentReceived: true, acceptLostDays: true },
      });
      const at = `/platform/merchants/${merchantId}/subscription`;
      const moved = await request(at, { method: "PUT", token: owner, body });
      assert.equal(moved.status, 200, JSON.stringify(moved.payload));
    };
    const on = (path, method = "GET", body = undefined) =>
      request(`/merchant/stores/${store.slug}${path}`, { method, token: store.token, body });
    return { ...store, merchantId, moveTo, on };
  };
}
