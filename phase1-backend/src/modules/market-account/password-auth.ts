/**
 * The market's sign-in, by the owner's decision of 2026-12-07: phone + PASSWORD, an email address
 * that is required and confirmed by a link, and recovery by that address. No SMS or WhatsApp code.
 *
 * What the phone is now: a number the shopper typed, unique to one account, NOT proven. So:
 *   · buying waits for the confirmed address (`assertShopperMayBuy`) — the address is what a
 *     stranger who typed someone else's number cannot also hold;
 *   · a store's customer row is never claimed by phone (market-cart/checkout/customer.ts);
 *   · the partner app does not attach to an account someone made here with that number
 *     (market-partner/partner/sign-in.ts).
 *
 * The doors follow the merchant door: constant work for an unknown phone (ABSENT_IDENTITY_HASH),
 * one refusal for «no such phone» and «wrong password», a rate limit per address in the route.
 */
import crypto from "node:crypto";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import {
  ABSENT_IDENTITY_HASH,
  createPasswordHash,
  createTypedSession,
  normalizeEmail,
  normalizeIraqiMobile,
  verifyPassword,
} from "../../auth/identity.js";
import { sealSecret } from "../../auth/secret-box.js";
import { publicUrl } from "../../notifications/messaging-compliance.service.js";
import { consumeStorefrontRateLimit } from "../../services/storefront/rate-limit.js";

const EMAIL_CONFIRM_EVENT_TYPE = "shopper.email_confirm";
const CONFIRM_TTL_MS = 48 * 60 * 60 * 1000;
const CONFIRM_RESEND_LIMIT = 5;
const CONFIRM_RESEND_WINDOW_MS = 60 * 60 * 1000;

const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

function phoneOrThrow(raw: unknown): string {
  try {
    return normalizeIraqiMobile(raw);
  } catch {
    throw new HttpError(
      422,
      "INVALID_PHONE",
      "رقم الهاتف غير صحيح — أدخل رقماً عراقياً مثل 07701234567."
    );
  }
}

const invalidCredentials = () =>
  new HttpError(401, "INVALID_SHOPPER_CREDENTIALS", "رقم الهاتف أو كلمة المرور غير صحيحة.");

/**
 * Queue the confirmation mail for the shopper's CURRENT address. Earlier links stop working: the
 * newest mail is the one he is reading, and an older one may have gone to an address he changed.
 */
export async function sendEmailConfirmation(
  shopperId: string,
  db: Pick<typeof prisma, "shopper" | "shopperEmailConfirmation" | "notificationOutbox"> = prisma
): Promise<{ delivery: "queued" | "unavailable" }> {
  const shopper = await db.shopper.findUniqueOrThrow({
    where: { id: shopperId },
    select: { email: true, emailVerifiedAt: true },
  });
  if (!shopper.email || shopper.emailVerifiedAt) return { delivery: "queued" };
  const token = crypto.randomBytes(32).toString("base64url");
  const link = publicUrl(`/market/confirm-email?token=${encodeURIComponent(token)}`);
  if (!link) return { delivery: "unavailable" };
  const now = new Date();
  await db.shopperEmailConfirmation.updateMany({
    where: { shopperId, consumedAt: null },
    data: { expiresAt: now },
  });
  await db.shopperEmailConfirmation.create({
    data: {
      shopperId,
      email: shopper.email,
      tokenHash: sha256(token),
      expiresAt: new Date(now.valueOf() + CONFIRM_TTL_MS),
    },
  });
  await db.notificationOutbox.create({
    data: {
      storeId: null,
      eventType: EMAIL_CONFIRM_EVENT_TYPE,
      recipientKind: "account",
      channel: "email",
      recipient: shopper.email,
      // Sealed like the reset link: the table keeps only the token's hash.
      payload: { confirmUrlSealed: sealSecret("email-confirm-link", link), expiresInHours: 48 },
    },
  });
  return { delivery: "queued" };
}

/** A new account: signed in at once, and buying once the address is confirmed. */
export async function registerShopper(input: {
  phone: string;
  fullName: string;
  email: string;
  password: string;
}) {
  const phone = phoneOrThrow(input.phone);
  const email = normalizeEmail(input.email);
  const passwordHash = await createPasswordHash(input.password);
  const [phoneHolder, emailHolder] = await Promise.all([
    prisma.shopper.findUnique({ where: { phoneNormalized: phone }, select: { id: true } }),
    prisma.shopper.findFirst({ where: { email }, select: { id: true } }),
  ]);
  if (phoneHolder)
    throw new HttpError(
      409,
      "SHOPPER_PHONE_TAKEN",
      "هذا الرقم مسجّل في السوق — سجّل الدخول، أو استعد كلمة المرور من «نسيت كلمة المرور»."
    );
  if (emailHolder)
    throw new HttpError(409, "SHOPPER_EMAIL_TAKEN", "هذا البريد مسجّل لحساب آخر في السوق.");
  const shopper = await prisma
    .$transaction(async (tx) => {
      const row = await tx.shopper.create({
        data: {
          phoneNormalized: phone,
          fullName: input.fullName.trim(),
          email,
          passwordHash,
          lastLoginAt: new Date(),
        },
      });
      const sent = await sendEmailConfirmation(row.id, tx);
      return { row, delivery: sent.delivery };
    })
    .catch((error: unknown) => {
      // Two sign-ups with one phone or address at once: the unique index answers the second.
      if ((error as { code?: string }).code === "P2002")
        throw new HttpError(409, "SHOPPER_PHONE_TAKEN", "هذا الرقم أو البريد مسجّل في السوق.");
      throw error;
    });
  const token = await createTypedSession("shopper", shopper.row.id);
  return { token, shopper: shopper.row, confirmation: shopper.delivery };
}

export async function loginShopper(input: { phone: string; password: string }) {
  let phone: string | null;
  try {
    phone = normalizeIraqiMobile(input.phone);
  } catch {
    phone = null;
  }
  const shopper = phone
    ? await prisma.shopper.findUnique({ where: { phoneNormalized: phone } })
    : null;
  // Constant work: an unknown phone costs what a wrong password costs.
  const passwordOk = await verifyPassword(
    input.password,
    shopper?.passwordHash ?? ABSENT_IDENTITY_HASH
  );
  if (!shopper || !shopper.passwordHash || !passwordOk) throw invalidCredentials();
  if (!shopper.isActive)
    throw new HttpError(403, "SHOPPER_DISABLED", "هذا الحساب موقوف. تواصل مع الدعم.");
  const row = await prisma.shopper.update({
    where: { id: shopper.id },
    data: { lastLoginAt: new Date() },
  });
  return { token: await createTypedSession("shopper", row.id), shopper: row };
}

/** The link from the mail. Spent once; an expired or replaced link says so. */
export async function confirmShopperEmail(token: unknown) {
  if (typeof token !== "string" || token.length < 20 || token.length > 200)
    throw confirmLinkInvalid();
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const row = await tx.shopperEmailConfirmation.findUnique({
      where: { tokenHash: sha256(token) },
      include: { shopper: { select: { email: true } } },
    });
    if (!row || row.consumedAt || row.expiresAt <= now || row.shopper.email !== row.email)
      throw confirmLinkInvalid();
    const spent = await tx.shopperEmailConfirmation.updateMany({
      where: { id: row.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (spent.count !== 1) throw confirmLinkInvalid();
    await tx.shopper.update({ where: { id: row.shopperId }, data: { emailVerifiedAt: now } });
    return { confirmed: true as const };
  });
}

function confirmLinkInvalid() {
  return new HttpError(
    400,
    "EMAIL_CONFIRM_LINK_INVALID",
    "رابط التأكيد غير صالح أو انتهى — اطلب رابطاً جديداً من صفحة حسابك."
  );
}

/** «أعد إرسال رابط التأكيد» — bounded per shopper, so the button cannot flood an inbox. */
export async function resendEmailConfirmation(shopperId: string) {
  await consumeStorefrontRateLimit({
    scope: "shopper_email_confirm",
    rawKey: shopperId,
    limit: CONFIRM_RESEND_LIMIT,
    windowMs: CONFIRM_RESEND_WINDOW_MS,
  });
  return sendEmailConfirmation(shopperId);
}

/**
 * Buying waits for a confirmed address — or for the partner app, which proved the phone itself.
 * Without this, a stranger who typed another person's number could order in that number's name.
 */
export async function assertShopperMayBuy(shopperId: string): Promise<void> {
  const shopper = await prisma.shopper.findUniqueOrThrow({
    where: { id: shopperId },
    select: { emailVerifiedAt: true, _count: { select: { partnerLinks: true } } },
  });
  if (shopper.emailVerifiedAt || shopper._count.partnerLinks > 0) return;
  throw new HttpError(
    403,
    "SHOPPER_EMAIL_UNCONFIRMED",
    "أكّد بريدك الإلكترونيّ أوّلاً — افتح الرابط الذي أرسلناه إليك، أو اطلب رابطاً جديداً من صفحة حسابك."
  );
}
