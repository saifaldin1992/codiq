/**
 * Two openings the cost and product-page suites (ج-2, K-7) share: an order-handling employee
 * (store_staff, no catalog.products.update) signed in with a password of his own, and a sold
 * order written straight to the database, its lines priced as given.
 */
import assert from "node:assert/strict";
import { jsonRequest } from "./json-request.mjs";
import { ownStaffPassword } from "./own-staff-password.ts";

/** Hires `${testId}.${tag}@codiq.test` in `roleCode`: his membership's id and access token. */
export async function hireInRole(request, base, { slug, token, testId, tag, roleCode }) {
  const email = `${testId}.${tag}@codiq.test`;
  const password = `${testId}-${tag}-temp-pass`;
  const hired = await request(`/merchant/stores/${slug}/team`, {
    method: "POST",
    token,
    body: {
      email,
      displayName: "موظف الطلبات",
      temporaryPassword: password,
      roleCode,
    },
  });
  assert.equal(hired.status, 201, JSON.stringify(hired.payload));
  await ownStaffPassword(base, slug, email, password);
  const login = await request(`/auth/staff/stores/${slug}/login`, {
    method: "POST",
    body: { email, password },
  });
  assert.ok(login.payload?.accessToken, "the employee signed in");
  return { id: hired.payload.membership.id, token: login.payload.accessToken };
}

/** The order employee, `${testId}.staff@codiq.test`: his access token. */
export const hireOrderStaff = async (request, base, who) =>
  (await hireInRole(request, base, { ...who, tag: "staff", roleCode: "store_staff" })).token;

/** The merchant hires an order employee, who signs in on `page`. */
export async function orderStaffOnPage(page, base, { slug, merchant, testId }) {
  const api = `${base}/api`;
  const request = jsonRequest(api);
  const { payload } = await request("/auth/merchant/login", {
    method: "POST",
    body: { identifier: merchant.email, password: merchant.password },
  });
  await hireOrderStaff(request, api, { slug, token: payload.accessToken, testId });
  const signedIn = await page.request.post(`${api}/auth/staff/stores/${slug}/login`, {
    headers: { origin: base },
    data: { email: `${testId}.staff@codiq.test`, password: `${testId}-staff-temp-pass` },
  });
  assert.ok(signedIn.ok(), `the employee's sign-in answered ${signedIn.status()}`);
}

/**
 * Writes one order with `lines` ({ product, variantId, quantity, unitPriceIqd }); `order` carries
 * storeId, orderNumber and anything else of the order's own (status, source, customerId…).
 */
export function sellLines(prisma, order, lines) {
  const total = lines.reduce((sum, line) => sum + line.quantity * line.unitPriceIqd, 0);
  return prisma.storeOrder.create({
    data: {
      status: "completed",
      source: "storefront",
      customerName: "زبون الاختبار",
      subtotalIqd: total,
      totalIqd: total,
      ...order,
      items: {
        create: lines.map((line) => ({
          productId: line.product.id,
          variantId: line.variantId,
          productName: line.product.name,
          quantity: line.quantity,
          unitPriceIqd: line.unitPriceIqd,
          lineTotalIqd: line.quantity * line.unitPriceIqd,
        })),
      },
    },
    include: { items: true },
  });
}
