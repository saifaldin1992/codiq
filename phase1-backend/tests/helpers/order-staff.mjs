/**
 * Two openings the cost and product-page suites (ج-2, K-7) share: an order-handling employee
 * (store_staff, no catalog.products.update) signed in with a password of his own, and a sold
 * order written straight to the database, its lines priced as given.
 */
import assert from "node:assert/strict";
import { ownStaffPassword } from "./own-staff-password.ts";

/** Hires `${testId}.staff@codiq.test` as store_staff and returns his access token. */
export async function hireOrderStaff(request, base, { slug, token, testId }) {
  const email = `${testId}.staff@codiq.test`;
  const password = `${testId}-staff-temp-pass`;
  const hired = await request(`/merchant/stores/${slug}/team`, {
    method: "POST",
    token,
    body: {
      email,
      displayName: "موظف الطلبات",
      temporaryPassword: password,
      roleCode: "store_staff",
    },
  });
  assert.equal(hired.status, 201, JSON.stringify(hired.payload));
  await ownStaffPassword(base, slug, email, password);
  const login = await request(`/auth/staff/stores/${slug}/login`, {
    method: "POST",
    body: { email, password },
  });
  assert.ok(login.payload?.accessToken, "the employee signed in");
  return login.payload.accessToken;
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
