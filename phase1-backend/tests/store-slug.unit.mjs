/**
 * ق-346 — a store link is 3 to 50 characters: lower-case English letters, digits and
 * inner hyphens. One character (easy to squat, and clashes with future short routes) and
 * two are refused, on sign-up and when a merchant adds a store. Both checks refuse the
 * shape before touching the database, so a refused link never reaches a query (the
 * merchant id below does not exist).
 */
import assert from "node:assert/strict";

const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const testDatabaseUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = testDatabaseUrl;
process.env.CODIQ_POSTGRES_URL = testDatabaseUrl;
const { registerMerchantWithStore } = await import("../src/services/registration.service.ts");
const { createMerchantStore } = await import("../src/services/merchant-store.service.ts");
const { prisma } = await import("../src/db/prisma.ts");

const signup = (storeSlug) =>
  registerMerchantWithStore({
    businessName: "نشاط تجريبي",
    email: "nobody@example.com",
    password: "x",
    storeName: "متجر تجريبي",
    storeSlug,
    ownerName: "تاجر",
    phone: "07700000000",
  });
const addStore = (slug) =>
  createMerchantStore("00000000-0000-0000-0000-000000000000", { name: "متجر", slug });

async function code(run) {
  try {
    await run();
    return "accepted";
  } catch (error) {
    return error?.code ?? error?.message ?? "error";
  }
}

for (const slug of ["a", "7", "ab", "a1", "-ab", "abc-", "a".repeat(51)]) {
  assert.equal(await code(() => signup(slug)), "INVALID_STORE_SLUG", `sign-up refuses «${slug}»`);
  assert.equal(await code(() => addStore(slug)), "INVALID_STORE_SLUG", `adding refuses «${slug}»`);
}
// Three and fifty pass the shape check: whatever stops them next is not the link.
for (const slug of ["abc", "a-b", "a".repeat(50)]) {
  assert.notEqual(await code(() => signup(slug)), "INVALID_STORE_SLUG", `sign-up takes «${slug}»`);
  assert.notEqual(await code(() => addStore(slug)), "INVALID_STORE_SLUG", `adding takes «${slug}»`);
}
await prisma.$disconnect();
console.log(JSON.stringify({ suite: "store-slug", ok: true }));
