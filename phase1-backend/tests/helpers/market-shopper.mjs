/**
 * A market shopper for tests, made the way a person makes one (owner's decision 2026-12-07):
 * phone + password + email over HTTP. The confirmation link is short-circuited by writing
 * `email_verified_at` directly, because the mail itself is proven in market-password.integration.
 *
 * `send(path, { method, body })` is the suite's own request function, so its cookie jar receives
 * the session the sign-up sets. It answers `{ status, payload }`.
 */
export const SHOPPER_TEST_PASSWORD = "MarketShopper!2026Strong";

export function shopperEmailFor(phone) {
  return `shopper-${String(phone).replace(/\D/g, "")}-${Date.now().toString(36)}@codiq.test`;
}

export async function registerTestShopper(
  send,
  prisma,
  phone,
  { confirmed = true, fullName = "متسوّق تجريبي", email = shopperEmailFor(phone) } = {}
) {
  // Every suite signs up from 127.0.0.1: the sign-up budgets are the real ones, and a whole CI run
  // is one address. Tests start each sign-up with those buckets empty.
  await prisma.storefrontRateLimit.deleteMany({
    where: { scope: { startsWith: "market_register" } },
  });
  const made = await send("/market/auth/register", {
    method: "POST",
    body: { phone, fullName, email, password: SHOPPER_TEST_PASSWORD },
  });
  // The same phone again (a suite signing one person in twice): that is a sign-in.
  if (made.status === 409 && made.payload?.error?.code === "SHOPPER_PHONE_TAKEN")
    return { ...(await loginTestShopper(send, phone)), email: null };
  if (made.status !== 201)
    throw new Error(`shopper sign-up failed: ${made.status} ${JSON.stringify(made.payload)}`);
  if (confirmed)
    await prisma.shopper.update({
      where: { id: made.payload.shopper.id },
      data: { emailVerifiedAt: new Date() },
    });
  return { ...made.payload, email };
}

/** Sign an existing shopper in by phone + the test password. */
export async function loginTestShopper(send, phone, password = SHOPPER_TEST_PASSWORD) {
  const signed = await send("/market/auth/login", { method: "POST", body: { phone, password } });
  if (signed.status !== 200)
    throw new Error(`shopper sign-in failed: ${signed.status} ${JSON.stringify(signed.payload)}`);
  return signed.payload;
}

/** A home address in al-Kadhimiya, Baghdad, saved over HTTP. Answers the saved address. */
export async function addHomeAddress(send, prisma, phone) {
  const district = await prisma.district.findFirstOrThrow({
    where: { governorateKey: "Baghdad", nameAr: "الكاظمية" },
  });
  const added = await send("/market/me/addresses", {
    method: "POST",
    body: {
      label: "البيت",
      recipientName: "علي",
      phone,
      altPhone: null,
      governorateKey: "Baghdad",
      districtId: district.id,
      addressLine: "شارع ٢٠",
      latitude: null,
      longitude: null,
    },
  });
  if (added.status !== 201)
    throw new Error(`address failed: ${added.status} ${JSON.stringify(added.payload)}`);
  return added.payload.address;
}

/**
 * Browser suites: the shopper exists (made directly, password and confirmed address), and the
 * suite signs in through the real form — phone + password, as a person does.
 */
export async function seedTestShopper(prisma, phone, { confirmed = true } = {}) {
  const { createPasswordHash, normalizeIraqiMobile } = await import("../../src/auth/identity.ts");
  const phoneNormalized = normalizeIraqiMobile(phone);
  const passwordHash = await createPasswordHash(SHOPPER_TEST_PASSWORD);
  const emailVerifiedAt = confirmed ? new Date() : null;
  return prisma.shopper.upsert({
    where: { phoneNormalized },
    update: { passwordHash, emailVerifiedAt },
    create: {
      phoneNormalized,
      email: shopperEmailFor(phoneNormalized),
      passwordHash,
      emailVerifiedAt,
    },
  });
}

export async function signInThroughUi(page, prisma, phone, options) {
  const shopper = await seedTestShopper(prisma, phone, options);
  await page.getByTestId("market-sign-in-phone").fill(phone);
  await page.getByTestId("market-sign-in-password").fill(SHOPPER_TEST_PASSWORD);
  await page.getByTestId("market-sign-in-submit").click();
  return shopper;
}
