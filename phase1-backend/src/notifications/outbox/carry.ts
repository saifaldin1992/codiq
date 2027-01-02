/**
 * Outbox worker — carry: the one place a row meets the carrier of its channel (ق-551).
 *
 * Mail and SMS go by the platform's provider. WhatsApp has its own, behind the platform's switch
 * (`whatsapp_messages`, off until the owner opens it for all or for one store), so a server with
 * no mail sender still carries it, and the other way round.
 */
import type { NotificationOutbox } from "@prisma/client";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { planOpens } from "../../services/entitlement/switches.js";
import { flagDecisions } from "../../services/feature-flags.service.js";
import { notificationKind } from "../messaging-compliance.service.js";
import type { NotificationProvider, ProviderResult } from "../notification-provider.js";
import { customerMailHtml } from "../store-mail.js";
import { whatsappProvider } from "../whatsapp-provider.js";
import { type renderMessage, replyToFor } from "./render.js";

const SWITCH = "whatsapp_messages";
type Refusal = { outcome: string } | null;

/**
 * Is WhatsApp open for this store, by the platform and in its plan (ق-558)? What belongs to no
 * store stays on mail.
 */
async function whatsappOpen(storeId: string | null): Promise<boolean> {
  if (!storeId) return false;
  const client = dbForPlatformDesk();
  const { merchantId } = await client.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { merchantId: true },
  });
  if ((await flagDecisions([SWITCH], { merchantId, storeId }, client))(SWITCH) !== true)
    return false;
  return planOpens(client, merchantId, "auto_whatsapp");
}

async function whatsappRefusal(row: NotificationOutbox): Promise<Refusal> {
  if (!(await whatsappOpen(row.storeId))) return { outcome: "whatsapp_off" };
  if (!whatsappProvider()) return { outcome: "whatsapp_not_configured" };
  // The unsubscribe list knows addresses, not numbers: no offer until a customer can agree here.
  if ((await notificationKind(row.eventType)) === "marketing")
    return { outcome: "whatsapp_no_consent" };
  return null;
}

/** Why this row cannot leave by its channel, whatever it says; null when it may be tried. */
export async function cannotLeave(
  row: NotificationOutbox,
  provider: NotificationProvider | null
): Promise<Refusal> {
  if (row.channel !== "whatsapp" && !provider) return { outcome: "no_provider_configured" };
  if (!row.recipient) return { outcome: "no_recipient_address" };
  return row.channel === "whatsapp" ? whatsappRefusal(row) : null;
}

type Letter = ReturnType<typeof renderMessage> & { unsubscribe?: string };

async function hand(
  row: NotificationOutbox & { recipient: string },
  provider: NotificationProvider | null,
  { subject, body, html, unsubscribe }: Letter
): Promise<ProviderResult> {
  const { recipient: to } = row;
  // ق-427: one message, however many times it is tried. ق-576: one that came back and is sent
  // again is another one to the company that carried it, or it would answer «taken» and send none.
  const key = row.providerMessageId ? `${row.id}.${row.providerMessageId}` : row.id;
  if (row.channel === "whatsapp") {
    const carrier = whatsappProvider();
    if (!carrier) return { ok: false, outcome: "whatsapp_not_configured" };
    return carrier.send({ to, event: row.eventType, body, key });
  }
  if (!provider) return { ok: false, outcome: "no_provider_configured" };
  if (row.channel === "sms") return provider.sendSms({ to, body });
  // ق-184: the reply path is per-audience, decided by `supportReplyTo` — the platform's own mail
  // (merchant, account) carries the platform's address. ق-199: a SHOPPER's mail carries the
  // STORE's support address, when the merchant has written one, so a reply to an order
  // confirmation reaches the shop and not the platform. This is the ONE place a message becomes
  // an email, so it is the one place the decision can be made once.
  return provider.sendEmail({
    ...{ to, subject, body, unsubscribe },
    html: html ?? (await customerMailHtml(row, body)),
    replyTo: await replyToFor(row),
    key,
  });
}

export async function carry(...message: Parameters<typeof hand>): Promise<ProviderResult> {
  try {
    return await hand(...message);
  } catch (error) {
    return {
      ok: false,
      outcome: error instanceof Error ? `provider_threw:${error.name}` : "provider_threw",
    };
  }
}
