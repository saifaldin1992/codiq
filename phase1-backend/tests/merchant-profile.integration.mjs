/**
 * Ideas study ع-11 — the merchant's profile, read and edited in place:
 *
 *   GET /merchant/profile answers the signed-in merchant's own name, business name, email and
 *   phone; PATCH changes the name and the business name (each alone, trimmed, 2–120
 *   characters) and nothing else — the email and the phone are sign-in identifiers and stay on
 *   «الأمان»; a bad value is refused and changes nothing; a store's staff member (not a
 *   merchant) and a stranger without a session are refused.
 *
 * Run: pnpm merchant-profile:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { hireOrderStaff } from "./helpers/order-staff.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `profile${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "merchant-profile-test-secret-only-not-for-production"
);
const phone = (n) => `+9647${n}${String(Date.now()).slice(-8)}`;

try {
  const a = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: phone(5),
    password: "ProfileA!2026Strong",
  });
  const read = await request("/merchant/profile", { token: a.token });
  assert.equal(read.status, 200, JSON.stringify(read.payload));
  assert.equal(read.payload.profile.ownerName, "صاحب المتجر");
  assert.equal(read.payload.profile.businessName, "تاجر a");
  assert.equal(read.payload.profile.email, `${testId}.a@codiq.test`);
  assert.match(read.payload.profile.phone, /^\+9647/);

  const patch = (body, token = a.token) =>
    request("/merchant/profile", { method: "PATCH", token, body });
  const renamed = await patch({ ownerName: "  علي   حسن " });
  assert.equal(renamed.status, 200, JSON.stringify(renamed.payload));
  assert.equal(renamed.payload.profile.ownerName, "علي حسن", "trimmed, inner spaces folded");
  assert.equal(renamed.payload.profile.businessName, "تاجر a", "the other field is kept");
  const business = await patch({ businessName: " عطور علي " });
  assert.equal(business.status, 200, JSON.stringify(business.payload));
  assert.equal(business.payload.profile.businessName, "عطور علي");
  assert.equal(business.payload.profile.ownerName, "علي حسن");

  // Each refusal keeps its code's status: the owner name 422 (INVALID_OWNER_NAME, as on every
  // form), the business name 400 (INVALID_BUSINESS_NAME, as at registration), a wrong type 422.
  const refusals = [
    [{ ownerName: "ع" }, 422],
    [{ businessName: "x".repeat(121) }, 400],
    [{ ownerName: 7 }, 422],
  ];
  for (const [bad, status] of refusals) {
    const refused = await patch(bad);
    assert.equal(
      refused.status,
      status,
      `${JSON.stringify(bad)}: ${JSON.stringify(refused.payload)}`
    );
  }
  const identifiers = await patch({ email: "new@codiq.test", phone: "+9647700000000" });
  assert.equal(identifiers.status, 422, "the email and the phone are not edited here");
  const stored = await prisma.merchant.findUnique({ where: { email: `${testId}.a@codiq.test` } });
  assert.equal(stored.ownerName, "علي حسن", "refusals change nothing");
  assert.equal(stored.businessName, "عطور علي");

  const staffToken = await hireOrderStaff(request, base, { slug: a.slug, token: a.token, testId });
  const staffRead = await request("/merchant/profile", { token: staffToken });
  assert.ok([401, 403].includes(staffRead.status), `staff: ${staffRead.status}`);
  const stranger = await request("/merchant/profile", {
    method: "PATCH",
    body: { ownerName: "س" },
  });
  assert.ok([401, 403].includes(stranger.status), `stranger: ${stranger.status}`);

  console.log("ع-11 merchant profile: all checks passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
