/**
 * ق-515 — the owner of a number answers about an order placed in its name without a code. The link
 * is in the message the store sends to that number about the order, and in nothing else; it names
 * one order and is signed. «ليس لي» marks the order for the store and takes it off the number's
 * record; «لي» asks for the code, and the device that read it confirms the order.
 */
import crypto from "node:crypto";
import { HttpError } from "../../auth/auth.errors.js";
import { toE164 } from "../../auth/contact-normalize.js";
import { buildKeys } from "../../auth/keys.js";
import { config } from "../../config.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { knownDevice } from "./devices.js";
import { publicUrl } from "../../notifications/messaging-compliance.service.js";
import { UUID_PATTERN } from "../keyset-cursor.js";

const keys = buildKeys(config.sessionJwtSecret, config.sessionJwtSecretPrevious).otp;
const signed = (orderId: string, key: Buffer) =>
  crypto.createHmac("sha256", key).update(`number-owner:${orderId}`).digest("base64url");

type Checked = {
  id: string;
  recipientPhone: string | null;
  customer: { phone: string | null; phoneNormalized: string | null } | null;
  phoneCheck: { result: string; disputedAt: Date | null } | null;
};
/** What a query names to know whose number an order was placed with, and what is known of it. */
export const NUMBER_FIELDS = {
  recipientPhone: true,
  customer: { select: { phone: true, phoneNormalized: true } },
  phoneCheck: { select: { result: true, disputedAt: true } },
} as const;

type NumberState = "confirmed" | "unconfirmed" | "disputed";
export function numberState(check: Checked["phoneCheck"]): NumberState | null {
  if (!check) return null;
  return check.disputedAt ? "disputed" : (check.result as NumberState);
}

const buyerPhone = ({ customer }: Checked) => customer?.phoneNormalized ?? toE164(customer?.phone);

/** The line under a message about an unconfirmed order; none when it goes to another's number. */
export function ownerLine(storeSlug: string, order: Checked): string {
  if (numberState(order.phoneCheck) !== "unconfirmed") return "";
  if (toE164(order.recipientPhone) !== buyerPhone(order)) return "";
  const token = `${order.id}.${signed(order.id, keys.signing)}`;
  const link = publicUrl(`/store/${encodeURIComponent(storeSlug)}/number?t=${token}`);
  return link ? `\nلم تطلب هذا الطلب؟ أخبرنا من هنا: ${link}` : "";
}

const linkInvalid = () => new HttpError(404, "NUMBER_LINK_INVALID", "الرابط غير صالح.");

function orderIdIn(token: string) {
  const [id = "", mac = ""] = token.split(".");
  if (!UUID_PATTERN.test(id)) throw linkInvalid();
  const given = Buffer.from(mac);
  const fits = keys.verifying.some((key) => {
    const expected = Buffer.from(signed(id, key));
    return expected.length === given.length && crypto.timingSafeEqual(expected, given);
  });
  if (!fits) throw linkInvalid();
  return id;
}

export async function orderInHisName(storeId: string, token: string) {
  const id = orderIdIn(token);
  const db = await dbForStore(storeId);
  const order = await db.storeOrder.findFirst({
    where: { id, storeId },
    select: {
      ...{ id: true, orderNumber: true, createdAt: true, paymentMethodCode: true },
      ...NUMBER_FIELDS,
    },
  });
  const phone = order && buyerPhone(order);
  const state = order && numberState(order.phoneCheck);
  if (!order || !phone || !state) throw linkInvalid();
  const { orderNumber, createdAt, paymentMethodCode } = order;
  return { id, phone, state, orderNumber, createdAt, cash: paymentMethodCode === "cod" };
}

/** Answers what the order's number is now. The last word wins until it is confirmed. */
export async function answerForNumber(
  storeId: string,
  token: string,
  answer: "mine" | "not_mine",
  device: string | undefined
): Promise<NumberState> {
  const { id, phone, state } = await orderInHisName(storeId, token);
  if (state === "confirmed") return state;
  const confirmed = answer === "mine" && (await knownDevice(storeId, phone, device));
  const db = await dbForStoreWrite(storeId);
  await db.orderPhoneCheck.updateMany({
    where: { orderId: id, storeId, result: "unconfirmed" },
    data: {
      result: confirmed ? "confirmed" : "unconfirmed",
      disputedAt: answer === "mine" ? null : new Date(),
    },
  });
  return (await orderInHisName(storeId, token)).state;
}
