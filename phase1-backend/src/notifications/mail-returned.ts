/**
 * ق-576 — «taken» is not «arrived». Resend says later what became of a message, by the number it
 * gave it; one that came back joins «رسائل لم تصل» with its reason.
 *
 * Both copies of the platform send from one account, and each hears of the other's messages: a
 * number this copy does not hold is not its business.
 */
import { setTimeout as wait } from "node:timers/promises";
import { dbForPlatformDesk } from "../db/tenant-router.js";
import type { ResendEvent } from "../http/schemas/webhooks.schema.js";

/** The news can overtake the answer that carries the number, so an unknown one is read twice. */
const SECOND_LOOK_MS = 1_500;

const find = (providerMessageId: string) =>
  dbForPlatformDesk().notificationOutbox.findUnique({
    where: { providerMessageId },
    select: { id: true, storeId: true, recipient: true, store: { select: { slug: true } } },
  });

/** The message Resend speaks of, when it is this copy's. */
export async function messageByNumber(number: unknown) {
  if (typeof number !== "string" || !number) return null;
  const now = await find(number);
  if (now) return now;
  await wait(SECOND_LOOK_MS);
  return find(number);
}

export const RETURNED_EVENTS = ["email.bounced", "email.suppressed", "email.failed"];

/** Sent again, these come back again: the address is mended first. */
export const ADDRESS_REFUSED = ["returned_address", "returned_suppressed"];
/** What the address itself answers, and nothing of ours. */
export const RETURNED_BY_ADDRESS = [...ADDRESS_REFUSED, "returned_full"];

/** The company's own short word, or nothing: it is kept on the row and shown. */
const word = (value: unknown) =>
  typeof value === "string" && /^[A-Za-z_]{1,60}$/.test(value) ? value : "unknown";

function whyReturned({ type, data }: ResendEvent): { lastOutcome: string } {
  if (type === "email.failed")
    return { lastOutcome: `returned_unsent:${word(data?.failed?.reason)}` };
  const { type: lasts, subType } = data?.bounce ?? {};
  if (type === "email.suppressed" || subType === "Suppressed")
    return { lastOutcome: "returned_suppressed" };
  if (lasts === "Permanent") return { lastOutcome: "returned_address" };
  if (subType === "MailboxFull") return { lastOutcome: "returned_full" };
  return { lastOutcome: `returned_refused:${word(subType)}` };
}

/** Marks the message that came back; the same news again, or old news of it, changes nothing. */
export async function recordReturned(event: ResendEvent) {
  const message = await messageByNumber(event.data?.email_id);
  if (!message) return { recorded: false, reason: "no_matching_message" };
  const { count } = await dbForPlatformDesk().notificationOutbox.updateMany({
    where: { id: message.id, providerMessageId: event.data?.email_id, status: "sent" },
    data: { status: "dead_letter", ...whyReturned(event) },
  });
  return count ? { recorded: true } : { recorded: false, reason: "duplicate" };
}
