/**
 * ق-425 — changing the encryption key carries every kept secret with it: after
 * `pnpm secrets:encrypt --reseal`, each one opens under the new key alone.
 *
 *   1. five secrets are written under the first key, one per column that keeps one;
 *   2. the rotation runs with the new key current and the first one declared as previous;
 *   3. with the first key withdrawn, all five still open, to the same value;
 *   4. a second run has nothing left to move.
 *
 * Run: pnpm secrets:rotation
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.ts";

const databaseUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = databaseUrl;
process.env.CODIQ_POSTGRES_URL = databaseUrl;
const { prisma } = await import("../src/db/prisma.ts");

const FIRST = crypto.randomBytes(48).toString("base64");
const SECOND = crypto.randomBytes(48).toString("base64");
const testId = `rot-${Date.now()}`;

/** The key is read once at import, so each key is a process of its own. */
const runAs = (keys, args) =>
  execFileSync(process.execPath, ["--import", "tsx", ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      NODE_ENV: "test",
      CODIQ_ENCRYPTION_KEY: keys.current,
      CODIQ_ENCRYPTION_KEY_PREVIOUS: keys.previous ?? "",
    },
  });
const box = (keys, call, values) =>
  JSON.parse(
    runAs(keys, [
      "--input-type=module",
      "-e",
      `const box = await import(${JSON.stringify(new URL("../src/auth/secret-box.ts", import.meta.url).href)});
       const values = ${JSON.stringify(values)};
       console.log(JSON.stringify(Object.fromEntries(
         Object.entries(values).map(([purpose, value]) => [purpose, box.${call}(purpose, value)]))));`,
    ])
  );
const rotate = () => {
  const out = runAs({ current: SECOND, previous: FIRST }, [
    new URL("../scripts/encrypt-secrets-at-rest.ts", import.meta.url).pathname,
    "--reseal",
  ]);
  return JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1)).secretsAtRest.columns;
};

const plain = {
  "platform-owner-totp": "OWNERSECRET234567",
  "platform-staff-totp": "STAFFSECRET234567",
  "merchant-totp": "MERCHANTSECRET2345",
  "notification-api-key": "provider-key-of-a-store",
  "webhook-signing-secret": "whsec_of_a_store",
  "meta-purchases-key": "EAAG-of-a-store",
  "digital-code": "CARD-1234-5678",
};
const made = {};

try {
  // Rows other suites sealed under a key of their own are not this rotation's to open.
  for (const table of ["platform_owners", "platform_staff", "merchants"])
    await prisma.$executeRawUnsafe(
      `UPDATE ${table} SET totp_secret = NULL, totp_enabled_at = NULL`
    );
  await prisma.$executeRawUnsafe("UPDATE notification_settings SET api_key = NULL");
  await prisma.$executeRawUnsafe("UPDATE store_marketing_settings SET meta_key_sealed = NULL");
  for (const table of ["store_webhooks", "digital_deliveries", "digital_codes"])
    await prisma.$executeRawUnsafe(`DELETE FROM ${table}`);

  const sealed = box({ current: FIRST }, "sealSecret", plain);
  const phone = `+96477${String(Date.now()).slice(-8)}`;
  made.owner = await prisma.platformOwner.create({
    data: {
      email: `${testId}-o@codiq.test`,
      displayName: "المالك",
      passwordHash: "x",
      totpSecret: sealed["platform-owner-totp"],
    },
    select: { id: true },
  });
  made.staff = await prisma.platformStaff.create({
    data: {
      email: `${testId}-s@codiq.test`,
      displayName: "موظّف",
      passwordHash: "x",
      roleCode: "accountant",
      totpSecret: sealed["platform-staff-totp"],
    },
    select: { id: true },
  });
  made.merchant = await prisma.merchant.create({
    data: {
      ownerName: "تاجر",
      businessName: "تجارة",
      phoneNormalized: phone,
      email: `${testId}-m@codiq.test`,
      passwordHash: "x",
      totpSecret: sealed["merchant-totp"],
    },
    select: { id: true },
  });
  made.store = await prisma.store.create({
    data: { merchantId: made.merchant.id, name: "متجر", slug: testId, defaultSubdomain: testId },
    select: { id: true },
  });
  await prisma.notificationSettings.create({
    data: { storeId: made.store.id, apiKey: sealed["notification-api-key"] },
  });
  await prisma.storeMarketingSettings.create({
    data: { storeId: made.store.id, metaKeySealed: sealed["meta-purchases-key"] },
  });
  await prisma.storeWebhook.create({
    data: {
      storeId: made.store.id,
      url: "https://hooks.example.com/codiq",
      secretSealed: sealed["webhook-signing-secret"],
      events: ["order.created"],
      createdBy: made.merchant.id,
    },
  });

  // A code on sale, and the same code as its buyer received it (ق-426).
  const product = await prisma.product.create({
    data: { storeId: made.store.id, sku: testId, name: "بطاقة", priceIqd: 1000 },
    select: { id: true },
  });
  const code = await prisma.digitalCode.create({
    data: {
      storeId: made.store.id,
      productId: product.id,
      code: sealed["digital-code"],
      codeKey: "under-the-first-key",
    },
    select: { id: true },
  });
  const line = { productId: product.id, sku: testId, productName: "بطاقة", quantity: 1 };
  made.order = await prisma.storeOrder.create({
    data: {
      storeId: made.store.id,
      orderNumber: testId,
      status: "completed",
      customerName: "زبون",
      customerEmail: `${testId}-c@codiq.test`,
      subtotalIqd: 1000,
      totalIqd: 1000,
      items: { create: [{ ...line, unitPriceIqd: 1000, lineTotalIqd: 1000 }] },
    },
    select: { id: true, items: { select: { id: true } } },
  });
  const delivery = await prisma.digitalDelivery.create({
    data: {
      storeId: made.store.id,
      orderId: made.order.id,
      orderItemId: made.order.items[0].id,
      unit: 1,
      productName: "بطاقة",
      kind: "code",
      payload: sealed["digital-code"],
    },
    select: { id: true },
  });

  const moved = rotate();
  assert.deepEqual(
    moved.map((row) => [row.column, row.resealed]),
    [
      ["platform_owners.totp_secret", 1],
      ["platform_staff.totp_secret", 1],
      ["merchants.totp_secret", 1],
      ["notification_settings.api_key", 1],
      ["store_webhooks.secret_sealed", 1],
      ["store_marketing_settings.meta_key_sealed", 1],
      ["digital_codes.code", 1],
      ["digital_deliveries.payload", 1],
    ],
    "every column that keeps a secret moves"
  );

  const byId = (row) => ({ where: { id: row.id } });
  const stored = {
    "platform-owner-totp": (await prisma.platformOwner.findUniqueOrThrow(byId(made.owner)))
      .totpSecret,
    "platform-staff-totp": (await prisma.platformStaff.findUniqueOrThrow(byId(made.staff)))
      .totpSecret,
    "merchant-totp": (await prisma.merchant.findUniqueOrThrow(byId(made.merchant))).totpSecret,
    "notification-api-key": (
      await prisma.notificationSettings.findUniqueOrThrow({ where: { storeId: made.store.id } })
    ).apiKey,
    "meta-purchases-key": (
      await prisma.storeMarketingSettings.findUniqueOrThrow({ where: { storeId: made.store.id } })
    ).metaKeySealed,
    "webhook-signing-secret": (
      await prisma.storeWebhook.findFirstOrThrow({ where: { storeId: made.store.id } })
    ).secretSealed,
    "digital-code": (await prisma.digitalCode.findUniqueOrThrow(byId(code))).code,
  };
  assert.deepEqual(
    box({ current: SECOND }, "openSecret", stored),
    plain,
    "each secret opens under the new key alone"
  );
  const { payload } = await prisma.digitalDelivery.findUniqueOrThrow(byId(delivery));
  assert.deepEqual(
    box({ current: SECOND }, "openSecret", { "digital-code": payload }),
    { "digital-code": plain["digital-code"] },
    "and so does the copy its buyer received"
  );
  assert.notEqual(
    (await prisma.digitalCode.findUniqueOrThrow(byId(code))).codeKey,
    "under-the-first-key",
    "a code's fingerprint moves with it"
  );
  assert.deepEqual(
    rotate().map((row) => [row.resealed, row.alreadySealed]),
    moved.map(() => [0, 1]),
    "a second run has nothing to move"
  );
  console.log(JSON.stringify({ suite: "secrets-rotation", ok: true, columns: moved.length }));
} finally {
  if (made.order) await prisma.storeOrder.delete({ where: { id: made.order.id } });
  if (made.merchant) await prisma.store.deleteMany({ where: { merchantId: made.merchant.id } });
  if (made.merchant) await prisma.merchant.delete({ where: { id: made.merchant.id } });
  if (made.staff) await prisma.platformStaff.delete({ where: { id: made.staff.id } });
  if (made.owner) await prisma.platformOwner.delete({ where: { id: made.owner.id } });
  await prisma.$disconnect();
}
