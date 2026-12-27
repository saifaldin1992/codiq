/**
 * ق-552 — ready messages a person sends from his own WhatsApp: the server writes the words and the
 * number, he presses send, and nobody pays a company. The platform opens them store by store with
 * the switch below, off until then; the three messages of a merchant to his customer (WA-1) are not
 * behind it.
 */
import { dbForStore } from "../../db/tenant-router.js";
import { flagDecisions } from "../feature-flags.service.js";

const SWITCH = "whatsapp_ready_messages";

export async function readyMessages(storeId: string, merchantId: string): Promise<boolean> {
  return (await flagDecisions([SWITCH], { merchantId, storeId }))(SWITCH) === true;
}

/** Opens WhatsApp with the words written: to `e164`, or to whom the sender picks when null. */
export const whatsappLink = (e164: string | null, words: string) =>
  `https://wa.me/${e164?.slice(1) ?? ""}?text=${encodeURIComponent(words)}`;

/** A customer to the store, about an order of his; null when the store wrote no number. */
export const aboutOrderLink = (storeNumber: string | null, orderNumber: string) =>
  storeNumber && whatsappLink(storeNumber, `مرحباً، بخصوص الطلب رقم ${orderNumber}`);

/** The same link on his order in the store itself: the order's page and the tracking page. */
export async function askStoreLink(storeId: string, orderNumber: string): Promise<string | null> {
  const db = await dbForStore(storeId);
  const { merchantId, supportWhatsapp } = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { merchantId: true, supportWhatsapp: true },
  });
  if (!(await readyMessages(storeId, merchantId))) return null;
  return aboutOrderLink(supportWhatsapp, orderNumber);
}
