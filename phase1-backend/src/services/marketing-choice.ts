/**
 * ق-483 — the store's offers, by the customer's own word, from «تفضيلاتي». Stopping them is always
 * his. Taking them back is his where he stopped them there: an address that said no from its own
 * inbox (the link in a message, a complaint) or through the platform is not signed up again by an
 * account that names it, because nothing proves the account and the inbox are one person.
 */
import { HttpError } from "../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../db/tenant-router.js";
import {
  normalizeEmail,
  recordUnsubscribe,
} from "../notifications/messaging-compliance.service.js";
import { customerPreferencesView } from "./config.service.js";

type ShopOf = { id: string; merchantId: string };
/** Whether the page may offer the switch, or why it does not. */
type Change = "free" | "no_email" | "stopped_by_mail";
type Offered = Change | "closed";

const rowOf = (storeId: string, email: string) => ({
  storeId_emailNormalized: { storeId, emailNormalized: normalizeEmail(email) },
});

async function changeOf(storeId: string, email: string | null): Promise<Change> {
  if (!email) return "no_email";
  const stopped = await (
    await dbForStore(storeId)
  ).notificationUnsubscribe.findUnique({
    where: rowOf(storeId, email),
    select: { source: true },
  });
  return !stopped || stopped.source === "account" ? "free" : "stopped_by_mail";
}

/** «تفضيلاتي» as the page reads it: what applies to him, and whether he may change the offers. */
export async function customerPreferences(store: ShopOf, email: string | null) {
  const [view, marketingChange] = await Promise.all([
    customerPreferencesView(store, email),
    changeOf(store.id, email),
  ]);
  // No level under the platform's opens what the platform closed for everyone.
  const { value, source } = view.marketingOptIn;
  const closed = value === false && source !== "customer";
  return { ...view, marketingChange: (closed ? "closed" : marketingChange) as Offered };
}

const REFUSED = {
  no_email: ["CUSTOMER_HAS_NO_EMAIL", "لا بريد في حسابك تصل إليه عروض المتجر."],
  stopped_by_mail: [
    "MARKETING_STOPPED_BY_MAIL",
    "أُوقفت العروض من رسالة وصلت بريدك، فلا تعود من هذه الصفحة.",
  ],
} as const;

export async function chooseMarketing(store: ShopOf, email: string | null, optIn: boolean) {
  const change = await changeOf(store.id, email);
  // Asking again for what already holds is not a refusal: the offers are stopped either way.
  const settled = change === "stopped_by_mail" && !optIn;
  if (change !== "free" && !settled) {
    const [code, message] = REFUSED[change];
    throw new HttpError(409, code, message);
  }
  if (email && !settled) {
    if (optIn)
      await (
        await dbForStoreWrite(store.id)
      ).notificationUnsubscribe.deleteMany({
        where: { storeId: store.id, emailNormalized: normalizeEmail(email), source: "account" },
      });
    else await recordUnsubscribe(store.id, email, "account");
  }
  return customerPreferences(store, email);
}
