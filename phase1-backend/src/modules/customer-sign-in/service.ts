/**
 * ق-519 (ق-448) — a store's customer enters by a code, or by his email and his password. Whoever
 * reads the code holds the number or the address, and the row it opens is this store's own.
 *
 * Asking says the same for a number or an address with no row here, and so does a wrong code.
 * What a first proof ends on a row somebody else may have opened is services/customer-proof.ts's.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import {
  ABSENT_IDENTITY_HASH,
  createPasswordHash,
  createTypedSession,
  normalizeEmail,
  normalizePhone,
  verifyPassword,
} from "../../auth/identity.js";
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { isEmailProviderConfigured } from "../../notifications/notification-provider.js";
import { emailOpens, endWhatOpened, NOT_HIS, PROVEN } from "../../services/customer-proof.js";
import { creditSpent } from "../../services/message-credit/balance.js";
import {
  readCode,
  sendCode,
  sendCodeQuietly,
  type CodeChannel,
} from "../../services/phone-codes/codes.js";
import { codeSender } from "../../services/phone-codes/provider.js";

type Store = { id: string };
type Who = { by: "phone"; phone: string } | { by: "email"; email: string };

/** What can carry a code from this store now: a fact about the store, never about a customer. */
export async function waysIn(storeId: string) {
  const phone = codeSender() !== null && !(await creditSpent(storeId));
  return { phone, email: isEmailProviderConfigured() };
}

const HIS = {
  ...{ id: true, email: true, fullName: true, passwordHash: true, isGuest: true },
  ...PROVEN,
} satisfies Prisma.CustomerSelect;
type Row = Prisma.CustomerGetPayload<{ select: typeof HIS }>;

/** The store's name on the message: he asked for it on this store's page. */
async function nameOf(storeId: string) {
  const db = await dbForStoreWrite(storeId);
  const row = await db.store.findUniqueOrThrow({ where: { id: storeId }, select: { name: true } });
  return row.name;
}

const addressOf = (who: Who) =>
  who.by === "phone" ? normalizePhone(who.phone) : normalizeEmail(who.email);

/** The row this number, or this address, opens in the store. */
async function rowOf(storeId: string, by: Who["by"], to: string): Promise<Row | null> {
  const db = await dbForStoreWrite(storeId);
  const key = by === "phone" ? { phoneNormalized: to } : { email: to };
  const row = await db.customer.findFirst({
    where: { storeId, isActive: true, ...key },
    select: HIS,
  });
  return row && (by === "phone" || emailOpens(row)) ? row : null;
}

export async function askForCode(store: Store, who: Who, channel: CodeChannel) {
  const to = addressOf(who);
  const ways = await waysIn(store.id);
  if (!ways[who.by])
    throw new HttpError(409, "CODES_NOT_SENT", "لا يُرسل رمز الآن. ادخل بكلمة المرور.");
  const asked = { place: { storeId: store.id }, purpose: "sign_in" as const, to };
  const his = await rowOf(store.id, who.by, to);
  const signedBy = await nameOf(store.id);
  await sendCodeQuietly({ ...asked, signedBy }, channel, his !== null);
}

/** Did he show more than the code: that the row was his before it? */
async function wasHis(row: Row, by: Who["by"], password: string | undefined) {
  if (row.phoneVerifiedAt !== null) return true;
  if (by === "email" && row.emailVerifiedAt !== null) return true;
  return password !== undefined && (await verifyPassword(password, row.passwordHash ?? ""));
}

type Typed = Who & { code: string; password?: string; newPassword?: string };

export async function enterByCode(store: Store, typed: Typed) {
  const to = addressOf(typed);
  // First: a password the policy refuses does not spend his code.
  const chosen = typed.newPassword ? await createPasswordHash(typed.newPassword) : null;
  await readCode({ place: { storeId: store.id }, purpose: "sign_in", to }, typed.code);
  const row = await rowOf(store.id, typed.by, to);
  if (!row)
    throw new HttpError(422, "CODE_SPENT", "الرمز غير صحيح، وانتهت محاولاته. اطلب رمزاً جديداً.");
  const kept = await wasHis(row, typed.by, typed.password);
  const now = new Date();
  const proof =
    typed.by === "phone"
      ? { phoneVerifiedAt: row.phoneVerifiedAt ?? now }
      : { emailVerifiedAt: row.emailVerifiedAt ?? now };
  const db = await dbForStoreWrite(store.id);
  await db.$transaction(async (tx) => {
    await tx.customer.update({
      where: { id: row.id },
      data: {
        ...(kept ? {} : NOT_HIS),
        ...proof,
        ...(chosen ? { passwordHash: chosen, isGuest: false } : {}),
      },
    });
    if (chosen || !kept) await endWhatOpened(tx, row.id, now);
  });
  return {
    customerId: row.id,
    accessToken: await createTypedSession("customer", row.id),
    passwordEnded: !kept && !chosen && row.passwordHash !== null,
  };
}

/** The same work and the same words for an address with no row, as at the phone's door. */
export async function enterByEmail(store: Store, input: { email: string; password: string }) {
  const db = await dbForStoreWrite(store.id);
  const email = normalizeEmail(input.email);
  const row = await db.customer.findFirst({
    where: { storeId: store.id, email, isActive: true },
    select: HIS,
  });
  const right = await verifyPassword(input.password, row?.passwordHash ?? ABSENT_IDENTITY_HASH);
  if (!row || !right)
    throw new HttpError(401, "INVALID_CUSTOMER_CREDENTIALS", "البريد أو كلمة المرور غير صحيحة.");
  if (row.emailVerifiedAt === null) throw notConfirmed(emailOpens(row));
  return { customerId: row.id, accessToken: await createTypedSession("customer", row.id) };
}

const notConfirmed = (byCode: boolean) =>
  new HttpError(
    403,
    "EMAIL_NOT_CONFIRMED",
    byCode
      ? "أكّد بريدك برمز قبل أول دخول به."
      : "هذا البريد غير مؤكّد. ادخل برقم هاتفك، ثم أكّده من صفحة طلباتك.",
    { byCode }
  );

/** His address, whether it signs him in, and whether a code can be sent to it now. */
export async function hisEmail(storeId: string, customerId: string) {
  const db = await dbForStoreWrite(storeId);
  const row = await db.customer.findFirst({ where: { id: customerId, storeId }, select: HIS });
  const confirmed = (row?.emailVerifiedAt ?? null) !== null;
  return { email: row?.email ?? null, confirmed, canSend: isEmailProviderConfigured() };
}

/** He is in: the address on his row is confirmed by a code sent to it. */
export async function askToConfirmEmail(store: Store, email: string | null) {
  if (!email) throw new HttpError(409, "NO_EMAIL", "لا بريد في حسابك.");
  if (!isEmailProviderConfigured())
    throw new HttpError(409, "CODES_NOT_SENT", "لا يُرسل رمز إلى البريد الآن.");
  const asked = { place: { storeId: store.id }, purpose: "confirm_email" as const, to: email };
  await sendCode({ ...asked, signedBy: await nameOf(store.id) }, "email");
}

export async function confirmEmail(
  storeId: string,
  customer: { id: string; email: string | null },
  code: string
) {
  if (!customer.email) throw new HttpError(409, "NO_EMAIL", "لا بريد في حسابك.");
  await readCode({ place: { storeId }, purpose: "confirm_email", to: customer.email }, code);
  const db = await dbForStoreWrite(storeId);
  await db.customer.updateMany({
    where: { id: customer.id, storeId, email: customer.email },
    data: { emailVerifiedAt: new Date() },
  });
}
