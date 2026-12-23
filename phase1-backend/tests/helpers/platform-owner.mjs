/**
 * For suites run through startTestApi: a platform owner's token, and a multipart upload of the
 * tiny PNG (plus any text fields) with the rate limits cleared first.
 */
import assert from "node:assert/strict";
import { TINY_PNG } from "./moto-bucket.mjs";

export async function platformOwnerToken(request, testId) {
  const email = `${testId}.owner@codiq.test`;
  const password = "OwnerPass123!Strong";
  await request("/auth/platform/register", {
    method: "POST",
    body: { email, password, displayName: "مالك" },
  });
  const signed = await request("/auth/platform/login", {
    method: "POST",
    body: { email, password },
  });
  assert.equal(signed.status, 200, JSON.stringify(signed.payload));
  return signed.payload.accessToken;
}

/** The platform-staff role that holds every permission code: who is refused beside the owner. */
export async function supervisorToken(prisma, testId) {
  const { createTypedSession } = await import("../../src/auth/identity.ts");
  const supervisor = await prisma.platformStaff.create({
    data: {
      email: `${testId}.supervisor@codiq.test`,
      passwordHash: "unused",
      displayName: "supervisor",
      roleCode: "supervisor",
      totpSecret: "unused-in-this-suite",
      totpEnabledAt: new Date(),
    },
  });
  return createTypedSession("platform_staff", supervisor.id);
}

export async function uploadPng({ base, prisma }, path, token, fields = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append("image", new Blob([TINY_PNG], { type: "image/png" }), "image.png");
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { origin: base, authorization: `Bearer ${token}` },
    body: form,
  });
  return { status: response.status, payload: await response.json().catch(() => null) };
}
