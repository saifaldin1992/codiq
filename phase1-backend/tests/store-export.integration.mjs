/**
 * Ideas study ح-6 — the store's full copy, one ZIP (ق-122: «أين بياناتي إن غادرت؟»).
 *
 *   1. The owner downloads a ZIP every unzip opens (CRCs checked) with the six files.
 *   2. customers.csv carries the customer, his phone, his order count and completed total;
 *      ledger.csv the completed order's entry; orders.csv and reviews.csv their rows.
 *   3. A name typed as a formula is defused in the sheet (CWE-1236), as in every export.
 *   4. A staff member — even one granted «settings.manage» — is refused: the owner only.
 *   5. Another merchant reaches nothing.
 *
 * Run: pnpm store-export:test
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { ownStaffPassword } from "./helpers/own-staff-password.js";

const testId = `sexp-${Date.now()}`;
const digits = String(Date.now()).slice(-6);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "store-export-test-secret-only-not-for-production"
);
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

async function download(slug, token) {
  await clearLimits();
  const response = await fetch(`${base}/merchant/stores/${slug}/export/full.zip`, {
    headers: { authorization: `Bearer ${token}` },
  });
  return {
    status: response.status,
    type: response.headers.get("content-type"),
    disposition: response.headers.get("content-disposition"),
    bytes: Buffer.from(await response.arrayBuffer()),
  };
}

const storeIds = [];
try {
  const storeOf = async (tag, n) => {
    const store = await merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+9647${n}${String(Date.now()).slice(-8)}`,
      password: "StoreExport!2026",
    });
    storeIds.push(store.id);
    return store;
  };
  const a = await storeOf("a", 7);
  const b = await storeOf("b", 8);
  await prisma.deliveryRate.create({
    data: { storeId: a.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: {
      storeId: a.id,
      sku: `${testId}-P`,
      name: "قميص قطن",
      priceIqd: 10000,
      stockQuantity: 9,
    },
  });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });

  // A guest order from a customer whose «name» is a formula, carried through to completed.
  const phone = `07716${digits}`;
  const shopper = cookieBrowser(base);
  await clearLimits();
  const added = await shopper.request(`/store/${a.slug}/cart/items`, {
    method: "POST",
    body: { variantId: variant.id, quantity: 1 },
  });
  await clearLimits();
  const placed = await shopper.request(`/store/${a.slug}/checkout/guest`, {
    method: "POST",
    headers: { "idempotency-key": `${testId}-1` },
    body: {
      cartVersion: added.payload.cart.version,
      fullName: "=HYPERLINK(1)",
      phone,
      address: {
        recipientName: "مستلم",
        fullAddress: "الكرادة، شارع ٦٢",
        city: "بغداد",
        governorate: "Baghdad",
        phoneContact: phone,
      },
      paymentMethodCode: "cod",
    },
  });
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  const order = placed.payload.order;
  const ordersPath = `/merchant/stores/${a.slug}/orders/${order.id}`;
  for (const toStatus of ["processing", "preparation", "out_for_delivery", "completed"]) {
    const current = await request(ordersPath, { token: a.token });
    const moved = await request(`${ordersPath}/status`, {
      method: "POST",
      token: a.token,
      body: { toStatus, expectedVersion: current.payload.order.version },
    });
    assert.equal(moved.status, 200, `${toStatus}: ${JSON.stringify(moved.payload)}`);
  }

  // ---------- 1. the owner's ZIP ----------
  const zip = await download(a.slug, a.token);
  assert.equal(zip.status, 200, zip.bytes.toString().slice(0, 300));
  assert.equal(zip.type, "application/zip");
  assert.match(zip.disposition, /attachment; filename="codiq-.*\.zip"/);
  const dir = mkdtempSync(path.join(tmpdir(), "store-export-"));
  writeFileSync(path.join(dir, "copy.zip"), zip.bytes);
  execFileSync("unzip", ["-tq", "copy.zip"], { cwd: dir }); // every CRC checks out
  execFileSync("unzip", ["-q", "copy.zip", "-d", "out"], { cwd: dir });
  const out = path.join(dir, "out");
  assert.deepEqual(readdirSync(out).sort(), [
    "README.txt",
    "customers.csv",
    "ledger.csv",
    "orders.csv",
    "products.csv",
    "reviews.csv",
  ]);
  const read = (name) => readFileSync(path.join(out, name), "utf8").replace(/^\uFEFF/, "");
  const rows = (name) => read(name).trim().split("\r\n");

  // ---------- 2 & 3. what each sheet says ----------
  const customers = rows("customers.csv");
  assert.equal(
    customers[0],
    "full_name,phone,email,guest,active,created_at,orders,completed_orders_total_iqd"
  );
  assert.equal(customers.length, 2);
  const cells = customers[1].split(",");
  assert.equal(cells[0], "'=HYPERLINK(1)", "the formula is defused");
  assert.ok(cells[1].endsWith(digits), "his phone");
  assert.deepEqual(cells.slice(-2), ["1", String(order.totalIqd)]);
  const ledger = rows("ledger.csv");
  assert.equal(ledger.length, 2, "one entry for the completed order");
  assert.ok(ledger[1].includes(order.orderNumber));
  assert.ok(read("orders.csv").includes(order.orderNumber));
  assert.ok(read("products.csv").includes(`${testId}-P`));
  assert.equal(rows("reviews.csv").length, 1, "the header, no reviews yet");
  assert.ok(read("README.txt").includes("customers.csv"));

  // ---------- 4. staff, even with settings.manage: refused ----------
  const staffEmail = `${testId}.staff@codiq.test`;
  const staffMade = await request(`/merchant/stores/${a.slug}/team`, {
    method: "POST",
    token: a.token,
    body: {
      email: staffEmail,
      displayName: "موظف التصدير",
      temporaryPassword: "store-export-temp-password",
      roleCode: "store_staff",
    },
  });
  assert.equal(staffMade.status, 201, JSON.stringify(staffMade.payload));
  await ownStaffPassword(base, a.slug, staffEmail, "store-export-temp-password");
  const granted = await request(
    `/merchant/stores/${a.slug}/team/${staffMade.payload.membership.id}/overrides`,
    {
      method: "PUT",
      token: a.token,
      body: { overrides: [{ permissionCode: "settings.manage", effect: "allow" }] },
    }
  );
  assert.equal(granted.status, 200, JSON.stringify(granted.payload));
  await clearLimits();
  const staffLogin = await request(`/auth/staff/stores/${a.slug}/login`, {
    method: "POST",
    body: { email: staffEmail, password: "store-export-temp-password" },
  });
  assert.equal(staffLogin.status, 200, JSON.stringify(staffLogin.payload));
  const asStaff = await download(a.slug, staffLogin.payload.accessToken);
  assert.equal(asStaff.status, 403, asStaff.bytes.toString());

  // ---------- 5. another merchant ----------
  const asStranger = await download(a.slug, b.token);
  assert.ok([403, 404].includes(asStranger.status), String(asStranger.status));

  console.log("store-export: ok");
} finally {
  server.close();
  await prisma.$disconnect();
}
