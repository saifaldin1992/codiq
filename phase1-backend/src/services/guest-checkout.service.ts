/**
 * ق-201 — buying without an account.
 *
 * ============================================================================
 * THE SHAPE, AND WHY
 * ============================================================================
 *
 * A guest is a CUSTOMER ROW WITHOUT A PASSWORD, keyed on his phone at this
 * store. Not an order without a customer: everything around checkout — the
 * idempotency key, the saved address, the coupon lock, the order
 * history, the merchant's directory — is keyed on a customer id, and the
 * checkout transaction is the most tested path on the platform. A shadow row
 * reuses all of it UNCHANGED. The second guest order from the same phone lands
 * on the same row, the merchant sees one person, and when the shopper later
 * chooses a password the row becomes his account with every order in it.
 *
 * ============================================================================
 * THREE RULES
 * ============================================================================
 *
 *  1. A phone that belongs to an ACCOUNT is refused as a guest. Attaching a
 *     stranger's order to somebody's account is the one thing this must never
 *     do — and the message tells him to sign in, which is what he wants anyway.
 *  2. A guest spends no points. He has none, and the route drops the key.
 *  3. ق-464 — THE ORDER IS THE CART IN HIS BROWSER, at the prices he saw. It is
 *     checked out as it stands, never merged into his number's row: nothing an
 *     earlier visit left there rides along, and a refusal leaves his cart where
 *     it was. A row this request created is taken back with the refusal, so his
 *     next press is a first visit again — with his session, once an order stands.
 */
import type { Orderer } from "./customer-proof.js";
import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { dbForStoreWrite } from "../db/tenant-router.js";
import { HttpError } from "../auth/auth.errors.js";
import { normalizeOptionalEmail, normalizePhone } from "../auth/identity.js";
import { checkout } from "./storefront.service.js";
import { guestCheckoutAllowed } from "./storefront-config.service.js";
import type { PhoneResult } from "./phone-codes/check-row.js";
import { inStoreLine } from "./storefront/checkout-queue.js";
import { customerOrderView } from "./storefront/order-view.js";

interface GuestIdentityInput {
  fullName?: unknown;
  phone?: unknown;
  email?: unknown;
}

const GUEST_SELECT = {
  id: true,
  storeId: true,
  fullName: true,
  email: true,
  phoneNormalized: true,
  isGuest: true,
} as const;
type GuestCustomer = Prisma.CustomerGetPayload<{ select: typeof GUEST_SELECT }>;

/**
 * The shadow row for this phone at this store: reused when it is a guest's,
 * refused when it is an account's — and `created` says which of the two the
 * caller may hand an identity to.
 *
 * ق-232 — A PHONE NUMBER IS NOT PROOF OF A PHONE NUMBER.
 *
 * ق-201 matched the row on the phone alone, and the route then minted a
 * customer session for it and echoed the row back. So anyone who knew a
 * shopper's mobile number — the courier who delivered to him, the neighbour, the
 * merchant's ex-employee — could type it into «الشراء كضيض» at that store and
 * receive a live session AS that shopper: his email in the response, and every
 * past order with its address and phone from `/account/orders`. Two audits found
 * it independently; the code confirmed it.
 *
 * The order still lands on the matched row, because that is what the phone IS
 * proof of: whoever the courier calls at this number is who receives the parcel,
 * and the merchant is right to see one customer rather than two. What the phone
 * is NOT proof of is the right to read that row's history — so a session, and
 * the row's stored email, are issued only for a row THIS request brought into
 * existence, where there is nothing to read yet. The returning guest places his
 * order like anyone else; to open an account on that history he goes through a
 * door that proves something: the password he set from his own first order
 * (`setGuestPassword`), or password recovery by the email the row already holds.
 */
export async function guestCustomerFor(
  storeId: string,
  input: GuestIdentityInput
): Promise<{ customer: GuestCustomer; created: boolean }> {
  if (!(await guestCheckoutAllowed(storeId)))
    throw new HttpError(
      422,
      "GUEST_CHECKOUT_DISABLED",
      "هذا المتجر يطلب تسجيل الدخول لإتمام الطلب."
    );
  if (typeof input.fullName !== "string" || input.fullName.trim().length < 2)
    throw new HttpError(422, "INVALID_FULL_NAME", "اكتب اسمك الكامل.");
  const fullName = input.fullName.trim().slice(0, 120);
  const phoneNormalized = normalizePhone(input.phone);
  const phone = typeof input.phone === "string" ? input.phone.trim() : null;
  const email = normalizeOptionalEmail(input.email);

  const existing = await prisma.customer.findFirst({
    where: { storeId, phoneNormalized },
    select: { id: true, isGuest: true, isActive: true, passwordHash: true },
  });
  // A row with a password is an account whatever its flag says: password
  // recovery (PR-1) writes the hash and, by its own rule, nothing else.
  if (existing && (!existing.isGuest || existing.passwordHash))
    throw new HttpError(
      409,
      "CUSTOMER_ACCOUNT_EXISTS",
      "هذا الرقم مسجّل لدينا — سجّل الدخول لإتمام الطلب."
    );
  if (existing && !existing.isActive)
    throw new HttpError(403, "CUSTOMER_DISABLED", "تعذر إتمام الطلب بهذا الرقم — تواصل مع المتجر.");
  try {
    if (existing) {
      // The row the courier already knows: the name typed today is the name he
      // reads. The email is NOT overwritten here any more — a stranger must not
      // be able to re-point a shopper's recovery address by typing his number.
      return {
        customer: await prisma.customer.update({
          where: { id: existing.id },
          data: { fullName, phone },
          select: GUEST_SELECT,
        }),
        created: false,
      };
    }
    return {
      customer: await prisma.customer.create({
        data: {
          storeId,
          fullName,
          phone,
          phoneNormalized,
          email,
          passwordHash: null,
          isGuest: true,
        },
        select: GUEST_SELECT,
      }),
      created: true,
    };
  } catch (error) {
    // `customers_store_email_present_uq`: the email he typed is somebody's account here.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      // Two taps at once: the other request created this guest a moment ago — the clash was on
      // the PHONE, not an email, so it is his row (review batch 2, ت-١٦).
      const twin = await prisma.customer.findFirst({
        where: { storeId, phoneNormalized, isGuest: true, passwordHash: null, isActive: true },
        select: GUEST_SELECT,
      });
      if (twin) return { customer: twin, created: false };
      throw new HttpError(
        409,
        "EMAIL_TAKEN",
        "هذا البريد مستخدم لحساب آخر في هذا المتجر — اتركه فارغاً أو سجّل الدخول."
      );
    }
    throw error;
  }
}

/**
 * One guest's order from beginning to end, on the store's turn (phase 23): who he is, then
 * `place`. A refusal takes back a row this request created — it holds no order, and kept, it
 * would make his next press a stranger's on a known number (ق-232): an order without a session.
 */
export async function asGuest<Result>(
  storeId: string,
  input: GuestIdentityInput,
  place: (customer: GuestCustomer, orderer: Orderer) => Promise<Result>
) {
  return inStoreLine(storeId, async () => {
    const { customer, created } = await guestCustomerFor(storeId, input);
    try {
      return { customer, created, result: await place(customer, created ? "new" : "known") };
    } catch (error) {
      if (created) await forgetGuest(storeId, customer.id);
      throw error;
    }
  });
}

async function forgetGuest(storeId: string, customerId: string) {
  const row = { id: customerId, storeId, isGuest: true, passwordHash: null, orders: { none: {} } };
  const db = await dbForStoreWrite(storeId);
  await db
    .$transaction([
      db.shoppingCart.deleteMany({ where: { storeId, customerId, customer: row } }),
      db.customer.deleteMany({ where: row }),
    ])
    // Another request put something on the row meanwhile: it stays, and the refusal stands.
    .catch(() => undefined);
}

/**
 * What the guest door answers with. ق-232: a number that already has history here gets its order
 * and nothing the row holds — the email on the order is the row's own.
 */
export function guestAnswer(
  { customer, created, result }: Placed,
  accessToken: string | null
) {
  const { replayed } = result;
  const order = customerOrderView(result.order);
  return {
    order: created ? order : { ...order, customerEmail: null },
    replayed,
    account: created ? customer : null,
    accessToken,
  };
}
type Placed = {
  customer: GuestCustomer;
  created: boolean;
  result: Awaited<ReturnType<typeof checkout>>;
};

interface GuestCheckoutInput {
  idempotencyKey?: unknown;
  cartVersion?: unknown;
  address?: unknown;
  paymentMethodCode?: unknown;
  couponCode?: unknown;
  note?: unknown;
  secondPhone?: unknown;
  expectedTotalIqd?: unknown;
  fulfilment?: unknown;
  phoneResult?: PhoneResult;
}

/** The guest's own cart, checked out as the row his phone names. */
export function guestCheckout(
  storeId: string,
  customer: GuestCustomer,
  guestToken: string | undefined,
  input: GuestCheckoutInput
) {
  const { idempotencyKey, cartVersion, address, paymentMethodCode, couponCode, note } = input;
  return checkout(storeId, customer.id, {
    ...{ idempotencyKey, cartVersion, address, paymentMethodCode, couponCode, note },
    expectedTotalIqd: input.expectedTotalIqd,
    fulfilment: input.fulfilment,
    secondPhone: input.secondPhone,
    phoneResult: input.phoneResult,
    guestCartToken: guestToken ?? "",
  });
}
