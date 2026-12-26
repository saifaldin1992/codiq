/**
 * Storefront registration with a phone this store already knows. Which door the refusal names
 * depends on who holds the number; registering never takes over a row by typing its number.
 */
import { HttpError } from "./auth.errors.js";
import { codeSender } from "../services/phone-codes/provider.js";
import { dbForStore } from "../db/tenant-router.js";

export async function refusePhoneHeldWithoutProof(storeId: string, phoneNormalized: string | null) {
  // ق-201 let a shopper who bought here as a GUEST register with the same phone
  // and receive HIS row — orders, addresses and points included. The intent was
  // right: one person must not become two identities. The mechanism was not:
  // nothing proved the phone was his, so anyone who knew a shopper's number
  // could set a password on that shopper's row and own everything on it.
  //
  // ق-232: a guest row is never claimed by typing its number. The row's owner
  // has two doors that prove something — the password he sets from his own
  // first order (`setGuestPassword`, on the session minted when the row was
  // created), and password recovery by the email the row already holds. The
  // refusal names whichever applies, so the honest shopper is sent somewhere
  // and the stranger is sent nowhere. (ق-212's hand-added customer is the same
  // case: the address the shop recorded is not the stranger's to read.)
  // A number that already belongs to an ACCOUNT is refused by `customers_store_phone_present_uq`
  // (DUPLICATE_CUSTOMER_PHONE in `errors.ts`); a market shopper's row gets the same code with
  // the door that is his: his orders live on that row and he signs in at the market.
  const holder = await (
    await dbForStore(storeId)
  ).customer.findFirst({
    where: { storeId: storeId, phoneNormalized },
    select: { email: true, isGuest: true, passwordHash: true, shopperId: true },
  });
  if (holder?.shopperId)
    throw new HttpError(
      409,
      "DUPLICATE_CUSTOMER_PHONE",
      "هذا الرقم يطلب من هذا المتجر عبر السوق — سجّل الدخول من السوق برقمك لتجد طلباتك."
    );
  const guest = holder?.isGuest && holder.passwordHash === null ? holder : null;
  if (guest) {
    if (codeSender())
      throw new HttpError(
        409,
        "CUSTOMER_PHONE_UNVERIFIED",
        "هذا الرقم اشترى من هنا سابقاً. ادخل برمز يصل إليه، وتجد طلباتك."
      );
    throw new HttpError(
      409,
      "CUSTOMER_PHONE_UNVERIFIED",
      guest.email
        ? "هذا الرقم اشترى من هنا سابقاً. لحماية طلباته لا نفتح حساباً عليه بالرقم وحده — استعمل «نسيت كلمة المرور» بالبريد المسجّل لديك، أو اطلب من المتجر ربط حسابك."
        : "هذا الرقم اشترى من هنا سابقاً. لحماية طلباته لا نفتح حساباً عليه بالرقم وحده — اطلب من المتجر ربط حسابك."
    );
  }
}
