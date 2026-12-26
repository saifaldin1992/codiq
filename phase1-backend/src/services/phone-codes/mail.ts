/** ق-519 — hands a code to the outbox, as a message of the store's to one address. */
import { prisma } from "../../db/prisma.js";
import { EMAIL_CODE_EVENT, sealedCode } from "../../notifications/email-code-message.js";

export async function mailCode(message: { storeId: string | null; to: string; code: string }) {
  await prisma.notificationOutbox.create({
    data: {
      ...{ storeId: message.storeId, eventType: EMAIL_CODE_EVENT, recipient: message.to },
      ...{ recipientKind: "account", channel: "email", payload: sealedCode(message.code) },
    },
  });
  return true;
}
